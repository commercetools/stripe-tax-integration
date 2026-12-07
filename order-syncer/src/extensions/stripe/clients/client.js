import Stripe from 'stripe';
import { loadConfig } from '../configurations/config.js';
import { TAX_CALCULATION_REFERENCE_FIELD } from '../../../constants/connectors.constants.js';

var stripeClient;

function createClient() {
  const apiToken = loadConfig().stripeRestrictedApiKey;
  return new Stripe(apiToken);
}

/**
 * Build the Stripe request that records the tax transaction of an order.
 * Returns undefined when the cart has no Stripe calculation reference, which means the order was
 * not taxed by this connector (for example a cart that did not use the ExternalAmount tax mode).
 * Pub/Sub delivers messages at least once, so the idempotency key makes a redelivered message
 * return the existing transaction instead of failing or creating a second one.
 */
export function buildTransactionRequest(orderId, cart) {
  const calculationId = cart?.custom?.fields?.[TAX_CALCULATION_REFERENCE_FIELD];
  if (!calculationId) return undefined;

  return {
    params: {
      calculation: calculationId,
      reference: orderId,
    },
    options: {
      idempotencyKey: `ct-order-${orderId}`,
    },
  };
}

export default async function createTaxTransaction(orderId, cart) {
  const request = buildTransactionRequest(orderId, cart);
  if (!request) return undefined;

  if (!stripeClient) stripeClient = createClient();
  return await stripeClient.tax.transactions.createFromCalculation(
    request.params,
    request.options
  );
}
