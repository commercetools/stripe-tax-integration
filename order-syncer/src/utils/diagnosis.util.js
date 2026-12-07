/**
 * Stable reason codes for every decision the order-syncer takes about an order message. They appear
 * in the logs as `reason=...` and are documented in the README (what happened, what to do).
 */
export const REASON = Object.freeze({
  TRANSACTION_RECORDED: 'TRANSACTION_RECORDED',

  // skipped: acknowledged, nothing to do
  MESSAGE_IGNORED: 'MESSAGE_IGNORED',
  ORDER_HAS_NO_CART: 'ORDER_HAS_NO_CART',
  ORDER_NOT_TAXED_BY_CONNECTOR: 'ORDER_NOT_TAXED_BY_CONNECTOR',

  // rejected: the message is unusable, acknowledged so it is not redelivered forever
  MESSAGE_MISSING_DATA: 'MESSAGE_MISSING_DATA',
  MESSAGE_UNDECODABLE: 'MESSAGE_UNDECODABLE',

  // failed: the Stripe transaction was not recorded
  CONFIG_INVALID: 'CONFIG_INVALID',
  STRIPE_KEY_MISSING: 'STRIPE_KEY_MISSING',
  STRIPE_AUTHENTICATION: 'STRIPE_AUTHENTICATION',
  STRIPE_PERMISSION: 'STRIPE_PERMISSION',
  STRIPE_CALCULATION_INVALID: 'STRIPE_CALCULATION_INVALID',
  STRIPE_RATE_LIMIT: 'STRIPE_RATE_LIMIT',
  STRIPE_CONNECTION: 'STRIPE_CONNECTION',
  STRIPE_API_ERROR: 'STRIPE_API_ERROR',
  COMMERCETOOLS_AUTHENTICATION: 'COMMERCETOOLS_AUTHENTICATION',
  COMMERCETOOLS_PERMISSION: 'COMMERCETOOLS_PERMISSION',
  COMMERCETOOLS_NOT_FOUND: 'COMMERCETOOLS_NOT_FOUND',
  COMMERCETOOLS_CONFLICT: 'COMMERCETOOLS_CONFLICT',
  COMMERCETOOLS_UNAVAILABLE: 'COMMERCETOOLS_UNAVAILABLE',
  ORDER_UPDATE_FAILED: 'ORDER_UPDATE_FAILED',
  UNEXPECTED_ERROR: 'UNEXPECTED_ERROR',
});

const STRIPE_HINTS = {
  [REASON.STRIPE_AUTHENTICATION]:
    'The Stripe key is invalid, revoked or expired. Create a new restricted key and update STRIPE_RESTRICTED_API_KEY.',
  [REASON.STRIPE_PERMISSION]:
    'The Stripe key lacks a permission. Give it "Tax calculations and transactions" = Write (tax_calculations_and_transactions_write).',
  [REASON.STRIPE_CALCULATION_INVALID]:
    'Stripe does not know the calculation referenced by the cart, or it expired (calculations are valid for 90 days), or it was made with a key of another mode (test/live).',
  [REASON.STRIPE_RATE_LIMIT]:
    'Stripe rate limit reached; the message is acknowledged, record the transaction again later.',
  [REASON.STRIPE_CONNECTION]: 'Stripe could not be reached.',
  [REASON.STRIPE_API_ERROR]: 'Stripe answered with an error, see details.',
};

const COMMERCETOOLS = {
  401: [
    REASON.COMMERCETOOLS_AUTHENTICATION,
    'commercetools rejected the API client credentials (CTP_CLIENT_ID / CTP_CLIENT_SECRET).',
  ],
  403: [
    REASON.COMMERCETOOLS_PERMISSION,
    'The API client lacks a scope (manage_orders is needed to read and update orders).',
  ],
  404: [
    REASON.COMMERCETOOLS_NOT_FOUND,
    'The order or its cart does not exist (any more), or CTP_PROJECT_KEY is wrong.',
  ],
  409: [
    REASON.COMMERCETOOLS_CONFLICT,
    'The order was modified concurrently and the update was retried without success.',
  ],
};

function classifyStripe(err) {
  const { type, code, statusCode } = err;
  if (type === 'StripeAuthenticationError' || statusCode === 401)
    return REASON.STRIPE_AUTHENTICATION;
  if (type === 'StripePermissionError' || statusCode === 403)
    return REASON.STRIPE_PERMISSION;
  if (type === 'StripeRateLimitError' || statusCode === 429)
    return REASON.STRIPE_RATE_LIMIT;
  if (type === 'StripeConnectionError') return REASON.STRIPE_CONNECTION;
  if (
    type === 'StripeInvalidRequestError' &&
    (code === 'resource_missing' || statusCode === 404 || statusCode === 400)
  )
    return REASON.STRIPE_CALCULATION_INVALID;
  return REASON.STRIPE_API_ERROR;
}

/**
 * Explain an error: which reason code, which message and what to do about it. Never includes
 * headers or keys, only Stripe's own error type/code/request id.
 */
export function diagnose(err) {
  const source = err?.errors instanceof Error ? err.errors : err;

  if (typeof source?.type === 'string' && source.type.startsWith('Stripe')) {
    const reason = classifyStripe(source);
    return {
      reason,
      message: `Stripe: ${source.message}`,
      hint: STRIPE_HINTS[reason],
      details: {
        stripeType: source.type,
        stripeCode: source.code,
        stripeStatus: source.statusCode,
        stripeRequestId: source.requestId,
      },
    };
  }

  if (source?.message === 'STRIPE_RESTRICTED_API_KEY is not provided.') {
    return {
      reason: REASON.STRIPE_KEY_MISSING,
      message: source.message,
      hint: 'Set the global secured configuration STRIPE_RESTRICTED_API_KEY.',
      details: {},
    };
  }

  if (err?.statusCode === 'InvalidEnvironmentVariablesError') {
    return {
      reason: REASON.CONFIG_INVALID,
      message: err.message,
      hint: 'Connect injects the CTP_* variables: check the deployment configuration.',
      details: { problems: err.errors },
    };
  }

  const status = source?.statusCode;
  if (Number.isInteger(status)) {
    const [reason, hint] = COMMERCETOOLS[status] ?? [
      status >= 500
        ? REASON.COMMERCETOOLS_UNAVAILABLE
        : REASON.UNEXPECTED_ERROR,
      status >= 500
        ? 'commercetools is unavailable; the message is redelivered.'
        : 'Unexpected commercetools answer, see details.',
    ];
    return {
      reason,
      message: `commercetools: ${source.message}`,
      hint,
      details: { commercetoolsStatus: status },
    };
  }

  return {
    reason: REASON.UNEXPECTED_ERROR,
    message: `Unexpected error: ${err?.message}`,
    hint: 'This is a bug of the connector. Report it with the order id and this log line.',
    details: { errorName: err?.name },
  };
}
