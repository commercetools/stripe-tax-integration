import _ from 'lodash';
import ExtensionError from '../errors/extension.error.js';
import ConnectorError from '../errors/connector.error.js';
import { OUTCOME, REASON } from './reasons.js';

const CONFIG_ERROR_STATUS = 'InvalidEnvironmentVariablesError';
const STRIPE_LOCATION_CODES = [
  'customer_tax_location_invalid',
  'invalid_tax_location',
  'shipping_address_invalid',
];

export function isStripeError(err) {
  return typeof err?.type === 'string' && err.type.startsWith('Stripe');
}

/** The parts of a Stripe error that are safe and useful to log (never the headers). */
export function stripeErrorDetails(err) {
  return _.pickBy(
    {
      type: err.type,
      code: err.code ?? err.raw?.code,
      statusCode: err.statusCode,
      requestId: err.requestId ?? err.raw?.requestId,
      param: err.param ?? err.raw?.param,
      stripeMessage: err.message,
    },
    (value) => !_.isNil(value)
  );
}

function failed(reason, message, hint, details) {
  return { outcome: OUTCOME.FAILED, reason, message, hint, details };
}

function diagnoseStripe(err) {
  const details = stripeErrorDetails(err);
  const { code, statusCode, type } = details;

  if (STRIPE_LOCATION_CODES.includes(code)) {
    return {
      outcome: OUTCOME.REJECTED,
      reason: REASON.STRIPE_TAX_LOCATION_INVALID,
      message: `Stripe could not determine the tax location from the shipping address: ${err.message}`,
      hint: 'Check the format of the shipping address country, state and postal code (https://docs.stripe.com/tax/customer-locations).',
      details,
    };
  }
  if (code === 'stripe_tax_inactive') {
    return failed(
      REASON.STRIPE_TAX_INACTIVE,
      'Stripe Tax is not activated on the Stripe account of this API key.',
      'Activate Stripe Tax in the Stripe Dashboard (https://docs.stripe.com/tax/set-up).',
      details
    );
  }
  if (code === 'livemode_mismatch') {
    return failed(
      REASON.STRIPE_LIVEMODE_MISMATCH,
      'The Stripe key mode (test or live) does not match the object it was used with.',
      'Use a test key with test data and a live key with live data.',
      details
    );
  }
  if (
    type === 'StripeAuthenticationError' ||
    code === 'api_key_expired' ||
    statusCode === 401
  ) {
    return failed(
      REASON.STRIPE_AUTHENTICATION,
      'Stripe rejected the API key.',
      'STRIPE_RESTRICTED_API_KEY is invalid, expired or revoked, or belongs to another Stripe account. Create a new restricted key and update the configuration.',
      details
    );
  }
  if (type === 'StripePermissionError' || statusCode === 403) {
    return failed(
      REASON.STRIPE_PERMISSION,
      'The Stripe API key is not allowed to calculate tax.',
      "Give the restricted key the 'Tax calculations and transactions' permission set to Write (tax_calculations_and_transactions_write).",
      details
    );
  }
  if (
    type === 'StripeRateLimitError' ||
    statusCode === 429 ||
    code === 'rate_limit'
  ) {
    return failed(
      REASON.STRIPE_RATE_LIMIT,
      'Stripe is rate limiting the requests.',
      'Reduce the number of cart updates that match the Extension trigger (CTP_EXTENSION_TRIGGER_CONDITION) or retry later.',
      details
    );
  }
  if (type === 'StripeConnectionError') {
    return failed(
      REASON.STRIPE_CONNECTION,
      'The connector could not reach Stripe.',
      'A network problem or a Stripe outage. Check https://status.stripe.com and the network egress of the connector.',
      details
    );
  }
  if (code === 'taxes_calculation_failed') {
    return failed(
      REASON.STRIPE_CALCULATION_FAILED,
      `Stripe could not calculate the tax: ${err.message}`,
      undefined,
      details
    );
  }
  if (type === 'StripeInvalidRequestError') {
    return failed(
      REASON.STRIPE_INVALID_REQUEST,
      `Stripe rejected the calculation request: ${err.message}`,
      'The cart data sent to Stripe is not accepted (see param). If it is not a data problem of the cart, this is a bug of the connector.',
      details
    );
  }
  return failed(
    REASON.STRIPE_API_ERROR,
    `Stripe returned an error: ${err.message}`,
    'Usually a temporary problem on the Stripe side.',
    details
  );
}

function diagnoseCommercetools(err) {
  const details = _.pickBy(
    {
      statusCode: err.statusCode,
      code: err.code,
      commercetoolsMessage: err.message,
    },
    (value) => !_.isNil(value)
  );
  switch (err.statusCode) {
    case 401:
      return failed(
        REASON.COMMERCETOOLS_AUTHENTICATION,
        'commercetools rejected the API client credentials.',
        'Check CTP_CLIENT_ID, CTP_CLIENT_SECRET, CTP_PROJECT_KEY and CTP_AUTH_URL. On Connect they come from the generated API client.',
        details
      );
    case 403:
      return failed(
        REASON.COMMERCETOOLS_PERMISSION,
        'The commercetools API client is missing a scope.',
        'The scopes must match inheritAs.apiClient.scopes in connect.yaml (manage_extensions, manage_subscriptions, manage_types, manage_orders).',
        details
      );
    case 404:
      return failed(
        REASON.COMMERCETOOLS_NOT_FOUND,
        'commercetools could not find the resource that was requested.',
        'For the custom type: it is created by the order-syncer post-deploy script. Check that CTP_CUSTOM_TYPE_KEY is the key of an existing type and that the post-deploy script ran.',
        details
      );
    case 409:
      return failed(
        REASON.COMMERCETOOLS_CONFLICT,
        'commercetools reported a concurrent modification.',
        undefined,
        details
      );
    default:
      return failed(
        REASON.COMMERCETOOLS_UNAVAILABLE,
        `commercetools returned an error: ${err.message}`,
        'Usually a temporary problem, or a wrong CTP_API_URL.',
        details
      );
  }
}

/**
 * Work out what a failure means: which outcome it is (the cart is rejected with a 400, or the
 * connector failed with a 500), the reason code, a human message and a hint on how to fix it.
 */
export function diagnose(err) {
  if (err instanceof ExtensionError) {
    return {
      outcome: OUTCOME.REJECTED,
      reason: err.reason ?? REASON.INVALID_CART,
      message: err.message,
      details: err.extensionExtraInfo,
    };
  }
  if (err instanceof ConnectorError) {
    return failed(err.reason, err.message, err.hint, err.details);
  }
  if (err?.statusCode === CONFIG_ERROR_STATUS) {
    const invalid = (err.errors ?? []).map((error) => error.message);
    return failed(
      REASON.CONFIG_INVALID,
      `The configuration is invalid: ${invalid.join(' ')}`,
      'Fix the environment variables listed. On Connect, CTP_* come from the generated API client and the Stripe key from the global configuration.',
      { invalid: (err.errors ?? []).map((error) => error.code) }
    );
  }
  if (isStripeError(err)) return diagnoseStripe(err);
  if (Number.isInteger(err?.statusCode)) return diagnoseCommercetools(err);

  return failed(
    REASON.UNEXPECTED_ERROR,
    `Unexpected error: ${err?.message}`,
    'This is a bug of the connector. Report it with the cart id and this log line.',
    { errorName: err?.name }
  );
}
