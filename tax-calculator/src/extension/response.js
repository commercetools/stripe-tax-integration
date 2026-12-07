import { OUTCOME } from './reasons.js';
import { diagnose } from './diagnosis.js';
import ExtensionError, {
  EXTENSION_ERROR_CODE_INVALID_INPUT,
} from '../errors/extension.error.js';
import {
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_SERVER_ERROR,
} from '../constants/http.status.constants.js';

/**
 * Translate an error into the response commercetools expects from an API Extension: 200/201 for
 * success, 400 with `{ errors: [{ code, message }] }` for a validation failure. Any other status is
 * reported to the API caller as an opaque ExtensionBadResponse, so everything that is not a
 * validation failure is answered with a sanitized 500. Details of those stay in the logs: Stripe and
 * commercetools errors carry request headers and ids that must not be sent back.
 * `diagnosis` is the result of diagnose(err), which the caller computes once for the logs.
 */
export function toExtensionResponse(err, diagnosis = diagnose(err)) {
  if (diagnosis.outcome === OUTCOME.REJECTED) {
    const isExtensionError = err instanceof ExtensionError;
    const error = {
      code: isExtensionError ? err.code : EXTENSION_ERROR_CODE_INVALID_INPUT,
      message: diagnosis.message,
    };
    const extraInfo = isExtensionError
      ? err.extensionExtraInfo
      : { field: 'shippingAddress' };
    if (extraInfo) error.extensionExtraInfo = extraInfo;
    return { status: HTTP_STATUS_BAD_REQUEST, body: { errors: [error] } };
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
