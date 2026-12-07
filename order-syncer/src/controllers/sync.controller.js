import { doValidation } from '../validators/order-change.validators.js';
import { decodeToJson } from '../utils/decoder.util.js';
import { getCartByOrderId } from '../clients/query.client.js';
import { updateOrderTaxTxn } from '../clients/update.client.js';
import {
  HTTP_STATUS_SUCCESS_NO_CONTENT,
  HTTP_STATUS_SERVER_ERROR,
  HTTP_STATUS_SUCCESS_ACCEPTED,
} from '../constants/http.status.constants.js';
import createTaxTransaction from '../extensions/stripe/clients/client.js';
import CustomError from '../errors/custom.error.js';
import { REASON, diagnose } from '../utils/diagnosis.util.js';
import { OUTCOME, logOutcome } from '../utils/outcome.logger.js';

/** Stage markers, so a failure says whether Stripe or the order update went wrong. */
class StageError extends Error {
  constructor(stage, cause, transactionId) {
    super(cause?.message, { cause });
    this.stage = stage;
    this.transactionId = transactionId;
  }
}

async function syncToTaxProvider(orderId, cart) {
  let transaction;
  try {
    transaction = await createTaxTransaction(orderId, cart);
  } catch (error) {
    throw new StageError('stripe', error);
  }

  if (!transaction) {
    return {
      outcome: OUTCOME.SKIPPED,
      reason: REASON.ORDER_NOT_TAXED_BY_CONNECTOR,
      message:
        'The cart has no Stripe tax calculation reference, so it was not taxed by this connector (tax mode other than ExternalAmount, or the tax calculation was skipped). Nothing to record.',
    };
  }

  if (transaction.id) {
    try {
      await updateOrderTaxTxn(transaction.id, orderId);
    } catch (error) {
      throw new StageError('order-update', error, transaction.id);
    }
  }
  return {
    outcome: OUTCOME.RECORDED,
    reason: REASON.TRANSACTION_RECORDED,
    stripeTransactionId: transaction.id,
  };
}

function describeFailure(err) {
  const cause = err instanceof StageError ? err.cause : err;
  const diagnosis = diagnose(cause);
  if (err instanceof StageError && err.stage === 'order-update') {
    return {
      ...diagnosis,
      message: `The Stripe tax transaction ${err.transactionId} was recorded, but saving its id on the order failed: ${diagnosis.message}`,
      details: {
        ...diagnosis.details,
        stripeTransactionId: err.transactionId,
        failedReason: diagnosis.reason,
      },
      reason: REASON.ORDER_UPDATE_FAILED,
    };
  }
  return diagnosis;
}

export const syncHandler = async (request, response) => {
  const context = {};
  try {
    // Receive the Pub/Sub message
    const encodedMessageBody = request.body?.message?.data;
    if (!encodedMessageBody) {
      throw new CustomError(
        HTTP_STATUS_SUCCESS_ACCEPTED,
        'Missing message data from incoming event message.',
        undefined,
        REASON.MESSAGE_MISSING_DATA
      );
    }

    let messageBody;
    try {
      messageBody = decodeToJson(encodedMessageBody);
    } catch (error) {
      // Acknowledge: a message that cannot be decoded will never succeed, redelivering it only loops
      throw new CustomError(
        HTTP_STATUS_SUCCESS_ACCEPTED,
        `The incoming message data could not be decoded: ${error.message}`,
        undefined,
        REASON.MESSAGE_UNDECODABLE
      );
    }
    context.messageType = messageBody?.type;
    context.orderId = messageBody?.resource?.id;
    doValidation(messageBody);

    const orderId = messageBody.resource.id;
    const cart = await getCartByOrderId(orderId);
    const result = cart
      ? await syncToTaxProvider(orderId, cart)
      : {
          outcome: OUTCOME.SKIPPED,
          reason: REASON.ORDER_HAS_NO_CART,
          message:
            'The order has no cart (for example an order created without one). Nothing to record.',
        };
    logOutcome({ ...context, ...result });
  } catch (err) {
    if (err instanceof CustomError && err.reason) {
      // Messages that are ignored or unusable: acknowledged
      logOutcome({
        ...context,
        outcome: [REASON.MESSAGE_IGNORED].includes(err.reason)
          ? OUTCOME.SKIPPED
          : OUTCOME.REJECTED,
        reason: err.reason,
        message: err.message.trim(),
      });
      return response.status(err.statusCode).send(err);
    }

    const diagnosis = describeFailure(err);
    const failure = err instanceof StageError ? err.cause : err;
    // Pub/Sub: 2xx acknowledges, anything else is redelivered. Stripe and order update failures are
    // acknowledged (as before); commercetools read errors keep their status; the rest is retried.
    let status = HTTP_STATUS_SERVER_ERROR;
    if (err instanceof StageError) status = HTTP_STATUS_SUCCESS_ACCEPTED;
    else if (Number.isInteger(failure?.statusCode)) status = failure.statusCode;
    logOutcome({
      ...context,
      outcome: OUTCOME.FAILED,
      reason: diagnosis.reason,
      message: diagnosis.message,
      hint: diagnosis.hint,
      ...diagnosis.details,
    });
    const body = new CustomError(status, diagnosis.message);
    return response.status(status).send(body);
  }

  // Return the response for the client
  return response.status(HTTP_STATUS_SUCCESS_NO_CONTENT).send();
};
