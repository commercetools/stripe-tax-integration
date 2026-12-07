import _ from 'lodash';
import { logger } from '../utils/logger.utils.js';
import { OUTCOME, REASON } from './reasons.js';

const LEVEL_BY_OUTCOME = {
  [OUTCOME.APPLIED]: 'info',
  // Normal while a cart is being built, nothing to do
  [OUTCOME.SKIPPED]: 'info',
  // The data of the cart has to change before it can be taxed
  [OUTCOME.REJECTED]: 'warn',
  // Someone has to look: configuration, key, permissions or a service outage
  [OUTCOME.FAILED]: 'error',
};

/** The identifying, non personal parts of a cart. Addresses and names are never logged. */
export function summarizeCart(cart) {
  if (!_.isPlainObject(cart)) return {};
  const address = cart.shippingAddress ?? cart.shipping?.[0]?.shippingAddress;
  return _.pickBy(
    {
      cartId: cart.id,
      cartState: cart.cartState,
      taxMode: cart.taxMode,
      shippingMode: cart.shippingMode,
      shippingCountry: address?.country,
      lineItemCount: Array.isArray(cart.lineItems)
        ? cart.lineItems.length
        : undefined,
    },
    (value) => !_.isNil(value)
  );
}

/**
 * Log what happened to a cart, once per request, always in the same shape:
 *
 *   [tax-calculation] Tax NOT applied to cart <id> (outcome=skipped reason=NO_SHIPPING_ADDRESS): <why>
 *   with the fields event, outcome, reason, cartId, hint, details... as JSON metadata.
 *
 * Search the logs for `[tax-calculation]` to see every decision, or for `reason=<CODE>` for one
 * cause. The reason codes are documented in the README.
 */
export function logOutcome({
  outcome,
  reason,
  message,
  hint,
  details,
  cart,
  correlationId,
  durationMs,
}) {
  const summary = summarizeCart(cart);
  const subject = `cart ${summary.cartId ?? 'unknown'}`;
  const zeroTax = reason === REASON.TAX_APPLIED_ZERO_TAX;
  const headline =
    outcome === OUTCOME.APPLIED && !zeroTax
      ? `Tax applied to ${subject}`
      : zeroTax
        ? `Tax applied to ${subject}, but Stripe calculated no tax`
        : `Tax NOT applied to ${subject}`;
  const level = zeroTax ? 'warn' : LEVEL_BY_OUTCOME[outcome];

  logger[level](
    `[tax-calculation] ${headline} (outcome=${outcome} reason=${reason})${message ? `: ${message}` : ''}`,
    _.pickBy(
      {
        event: 'tax_calculation',
        outcome,
        reason,
        ...summary,
        correlationId,
        hint,
        durationMs,
        ...details,
      },
      (value) => !_.isNil(value)
    )
  );
}
