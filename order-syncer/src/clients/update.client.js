import { createApiRoot } from './create.client.js';
import CustomError from '../errors/custom.error.js';
import { HTTP_STATUS_SUCCESS_ACCEPTED } from '../constants/http.status.constants.js';
import { getOrder } from './query.client.js';
import { TAX_TRANSACTION_REFERENCE_FIELD } from '../constants/connectors.constants.js';

export async function updateOrderTaxTxn(taxTxnId, orderId) {
  let actions = [];
  actions.push({
    action: 'setCustomField',
    name: TAX_TRANSACTION_REFERENCE_FIELD,
    value: taxTxnId,
  });

  const order = await getOrder(orderId);
  return await createApiRoot()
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
    .execute()
    .catch((error) => {
      throw new CustomError(HTTP_STATUS_SUCCESS_ACCEPTED, error.message, error);
    });
}
