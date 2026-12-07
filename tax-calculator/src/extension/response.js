import ExtensionError, {
  EXTENSION_ERROR_CODE_INVALID_INPUT,
} from '../errors/extension.error.js';
import {
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_SERVER_ERROR,
} from '../constants/http.status.constants.js';

const STRIPE_CODE_TAX_LOCATION_INVALID = 'customer_tax_location_invalid';

/**
 * Translate an error into the response commercetools expects from an API Extension: 200/201 for
 * success, 400 with `{ errors: [{ code, message }] }` for a validation failure. Any other status is
 * reported to the API caller as an opaque ExtensionBadResponse, so everything that is not a
 * validation failure is answered with a sanitized 500. Details of those stay in the logs: Stripe and
 * commercetools errors carry request headers and ids that must not be sent back.
 */
export function toExtensionResponse(err) {
  if (err instanceof ExtensionError) {
    const error = { code: err.code, message: err.message };
    if (err.extensionExtraInfo)
      error.extensionExtraInfo = err.extensionExtraInfo;
    return { status: HTTP_STATUS_BAD_REQUEST, body: { errors: [error] } };
  }

  if ((err?.code ?? err?.raw?.code) === STRIPE_CODE_TAX_LOCATION_INVALID) {
    return {
      status: HTTP_STATUS_BAD_REQUEST,
      body: {
        errors: [
          {
            code: EXTENSION_ERROR_CODE_INVALID_INPUT,
            message: `Stripe could not determine the tax location from the shipping address: ${err.message}`,
            extensionExtraInfo: { field: 'shippingAddress' },
          },
        ],
      },
    };
  }

  return {
    status: HTTP_STATUS_SERVER_ERROR,
    body: {
      errors: [
        {
          code: 'General',
          message: 'The tax calculation failed. See the tax-calculator logs.',
        },
      ],
    },
  };
}
