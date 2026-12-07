import { createApiRoot } from './create.client.js';
import CustomError from '../errors/custom.error.js';
import { HTTP_STATUS_SUCCESS_ACCEPTED } from '../constants/http.status.constants.js';
import { getOrder } from './query.client.js';
import { TAX_TRANSACTION_REFERENCE_FIELD } from '../constants/connectors.constants.js';

const HTTP_STATUS_CONFLICT = 409;
export const MAX_UPDATE_ATTEMPTS = 3;

/**
 * Save the Stripe tax transaction id on the order. The order is read right before the update to use
 * its current version; when it is modified in between (409 ConcurrentModification) it is read again
 * and the update retried, so that the transaction id is not lost to a concurrent order update.
 * `dependencies` are injectable for tests.
 */
export async function updateOrderTaxTxn(
  taxTxnId,
  orderId,
  dependencies = { getOrder, createApiRoot }
) {
  const actions = [
    {
      action: 'setCustomField',
      name: TAX_TRANSACTION_REFERENCE_FIELD,
      value: taxTxnId,
    },
  ];

  for (let attempt = 1; ; attempt++) {
    try {
      const order = await dependencies.getOrder(orderId);
      return await dependencies
        .createApiRoot()
        .orders()
        .withId({
          ID: order.id,
        })
        .post({
          body: {
            actions: actions,
            version: order.version,
          },
        })
        .execute();
    } catch (error) {
      if (
        error?.statusCode === HTTP_STATUS_CONFLICT &&
        attempt < MAX_UPDATE_ATTEMPTS
      ) {
        continue;
      }
      if (error instanceof CustomError) throw error;
      throw new CustomError(HTTP_STATUS_SUCCESS_ACCEPTED, error.message, error);
    }
  }
}
