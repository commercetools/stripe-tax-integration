import _ from 'lodash';
import stripe from 'stripe';
import { HTTP_STATUS_SUCCESS_ACCEPTED } from '../constants/http.status.constants.js';
import ExtensionError, {
  EXTENSION_ERROR_CODE_INVALID_INPUT,
  EXTENSION_ERROR_CODE_INVALID_OPERATION,
} from '../errors/extension.error.js';
import configUtils from '../utils/config.util.js';
import { createApiRoot } from '../clients/create.client.js';
import { TAX_CALCULATION_REFERENCE_FIELD } from '../constants/custom.type.constants.js';
import { prepareTaxCalculation } from '../extension/cart.preparation.js';
import { buildStripeCalculationRequest } from '../extension/stripe.request.js';
import {
  buildLineItemTaxActions,
  summarizeCalculation,
} from '../extension/tax.actions.js';
import { toExtensionResponse } from '../extension/response.js';
import { diagnose } from '../extension/diagnosis.js';
import { logOutcome } from '../extension/logging.js';
import { OUTCOME, REASON } from '../extension/reasons.js';
import ConnectorError from '../errors/connector.error.js';

const EXTERNAL_AMOUNT_TAX_MODE = 'ExternalAmount';

/**
 * Handles the API Extension call made by commercetools when a cart matching the trigger is
 * created or updated. Answers with the update actions that store the Stripe tax calculation on the
 * cart (200), with no actions when the cart is not ready to be taxed, or with a validation failure
 * (400, see extension/response.js).
 *
 * Every call ends in exactly one log line saying whether tax was applied and, if not, why (see
 * extension/logging.js and the reason codes in extension/reasons.js).
 */
export const taxHandler = async (request, response) => {
  const startedAt = Date.now();
  const cart = request.body?.resource?.obj;
  const context = {
    cart,
    correlationId: request.get?.('x-correlation-id'),
  };
  const durationMs = () => Date.now() - startedAt;

  try {
    if (_.isEmpty(cart)) {
      throw new ExtensionError(
        EXTENSION_ERROR_CODE_INVALID_INPUT,
        'Missing cart information in the request body.',
        undefined,
        REASON.INVALID_CART
      );
    }

    const prepared = prepareTaxCalculation(cart);
    if (prepared.skip) {
      logOutcome({
        ...context,
        outcome: OUTCOME.SKIPPED,
        reason: prepared.skip.reason,
        message: prepared.skip.message,
        durationMs: durationMs(),
      });
      return response
        .status(HTTP_STATUS_SUCCESS_ACCEPTED)
        .send({ actions: [] });
    }

    // Fail before calling Stripe if the tax mode cannot be set on this cart
    const taxModeActions = buildTaxModeActions(cart);

    const config = configUtils.readConfiguration();
    if (!config.stripeRestrictedApiKey) {
      throw new ConnectorError(
        REASON.STRIPE_KEY_MISSING,
        'STRIPE_RESTRICTED_API_KEY is not set.',
        {
          hint: 'Set the global secured configuration STRIPE_RESTRICTED_API_KEY (a Stripe restricted key with the tax_calculations_and_transactions_write permission).',
        }
      );
    }
    const stripeInstance = new stripe(config.stripeRestrictedApiKey);
    const calculation = await stripeInstance.tax.calculations.create(
      buildStripeCalculationRequest(prepared)
    );

    const actions = [
      ...taxModeActions,
      await buildCalculationReferenceAction(cart, calculation.id),
      ...buildLineItemTaxActions(calculation, prepared.address.country),
    ];

    const summary = summarizeCalculation(calculation);
    logOutcome({
      ...context,
      outcome: OUTCOME.APPLIED,
      reason: summary.zeroTax
        ? REASON.TAX_APPLIED_ZERO_TAX
        : REASON.TAX_APPLIED,
      message: summary.zeroTax
        ? 'The tax amount is 0.'
        : `${actions.length - 1} actions returned.`,
      hint: summary.hint,
      details: {
        ...summary.details,
        taxModeChanged: taxModeActions.length > 0,
      },
      durationMs: durationMs(),
    });
    return response.status(HTTP_STATUS_SUCCESS_ACCEPTED).send({ actions });
  } catch (err) {
    // Diagnose and build the response before logging: the logger can alter the error it is given
    const diagnosis = diagnose(err);
    const { status, body } = toExtensionResponse(err, diagnosis);
    logOutcome({ ...context, ...diagnosis, durationMs: durationMs() });
    return response.status(status).send(body);
  }
};

/**
 * setLineItemTaxAmount only works on carts in the ExternalAmount tax mode, so a cart that matched
 * the Extension trigger in another mode is switched first. The returned actions must come first.
 * commercetools does not allow changeTaxMode on Frozen carts, so those are rejected up front with
 * an explicit message instead of failing later with a commercetools error.
 */
export function buildTaxModeActions(cart) {
  if (cart.taxMode === EXTERNAL_AMOUNT_TAX_MODE) return [];

  if (cart.cartState === 'Frozen') {
    throw new ExtensionError(
      EXTENSION_ERROR_CODE_INVALID_OPERATION,
      `The cart is frozen and its tax mode is ${cart.taxMode}, but commercetools does not allow changing the tax mode of a frozen cart. ` +
        `Set the tax mode to ${EXTERNAL_AMOUNT_TAX_MODE} before the cart is frozen, or let the Extension trigger on active carts (CTP_EXTENSION_TRIGGER_CONDITION).`,
      undefined,
      REASON.FROZEN_CART_WRONG_TAX_MODE
    );
  }

  return [{ action: 'changeTaxMode', taxMode: EXTERNAL_AMOUNT_TAX_MODE }];
}

let customTypeId;

/**
 * Resolve (and cache) the id of the custom type configured by CTP_CUSTOM_TYPE_KEY.
 * The type is created or extended by the order-syncer post-deploy script.
 */
async function getCustomTypeId(typeKey) {
  if (!customTypeId) {
    const { body } = await createApiRoot()
      .types()
      .withKey({ key: typeKey })
      .get()
      .execute();
    customTypeId = body.id;
  }
  return customTypeId;
}

/**
 * Store the Stripe calculation id on the cart without losing custom fields the cart already has.
 * setCustomType replaces the whole custom object, so it is only used for carts without a custom type.
 */
export async function buildCalculationReferenceAction(
  cart,
  calculationId,
  resolveTypeId = getCustomTypeId
) {
  const typeKey = configUtils.readConfiguration().customTypeKey;

  if (!cart.custom?.type) {
    return {
      action: 'setCustomType',
      type: {
        key: typeKey,
        typeId: 'type',
      },
      fields: {
        [TAX_CALCULATION_REFERENCE_FIELD]: calculationId,
      },
    };
  }

  if (cart.custom.type.id !== (await resolveTypeId(typeKey))) {
    throw new ExtensionError(
      EXTENSION_ERROR_CODE_INVALID_OPERATION,
      `The cart already uses another custom type. Set CTP_CUSTOM_TYPE_KEY to the key of the type used on your carts (currently "${typeKey}").`,
      undefined,
      REASON.CART_CUSTOM_TYPE_MISMATCH
    );
  }

  return {
    action: 'setCustomField',
    name: TAX_CALCULATION_REFERENCE_FIELD,
    value: calculationId,
  };
}
