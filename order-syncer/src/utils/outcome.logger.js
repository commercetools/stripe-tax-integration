import { logger } from './logger.util.js';

export const OUTCOME = Object.freeze({
  RECORDED: 'recorded',
  SKIPPED: 'skipped',
  REJECTED: 'rejected',
  FAILED: 'failed',
});

const LEVEL = {
  [OUTCOME.RECORDED]: 'info',
  [OUTCOME.SKIPPED]: 'info',
  [OUTCOME.REJECTED]: 'warn',
  [OUTCOME.FAILED]: 'error',
};

/**
 * One structured log line per processed message, so that "was the Stripe tax transaction of this
 * order recorded, and if not why" is a single search for the order id.
 */
export function logOutcome({
  outcome,
  reason,
  message,
  orderId,
  hint,
  ...rest
}) {
  const subject = orderId ? `order ${orderId}` : 'message';
  const prefix =
    outcome === OUTCOME.RECORDED
      ? `[order-sync] Tax transaction recorded for ${subject}`
      : `[order-sync] Tax transaction NOT recorded for ${subject} (outcome=${outcome} reason=${reason})`;
  const meta = { event: 'order_sync', outcome, reason, orderId, hint, ...rest };
  Object.keys(meta).forEach((k) => meta[k] === undefined && delete meta[k]);
  logger[LEVEL[outcome]](message ? `${prefix}: ${message}` : prefix, meta);
}
