import { HTTP_STATUS_BAD_REQUEST } from '../constants/http.status.constants.js';

/**
 * Codes accepted by commercetools in the `errors` array of an API Extension validation failure.
 * See https://docs.commercetools.com/api/projects/api-extensions#validation-failed
 */
export const EXTENSION_ERROR_CODE_INVALID_INPUT = 'InvalidInput';
export const EXTENSION_ERROR_CODE_INVALID_OPERATION = 'InvalidOperation';

/**
 * A validation failure to report to the API caller: the request is rejected with a 400 and the
 * message is shown to whoever triggered the cart update. `reason` is the code used in the logs
 * (see extension/reasons.js).
 */
export default class ExtensionError extends Error {
  constructor(code, message, extensionExtraInfo, reason) {
    super(message);
    this.name = 'ExtensionError';
    this.code = code;
    this.reason = reason;
    this.statusCode = HTTP_STATUS_BAD_REQUEST;
    if (extensionExtraInfo) {
      this.extensionExtraInfo = extensionExtraInfo;
    }
  }
}
