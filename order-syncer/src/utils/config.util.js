import CustomError from '../errors/custom.error.js';
import { DEFAULT_CTP_CUSTOM_TYPE_KEY } from '../constants/connectors.constants.js';
import envValidators from '../validators/env-var.validator.js';
import { getValidateMessages } from '../validators/helpers.validator.js';

/**
 * Read the configuration env vars
 * (Add yours accordingly)
 *
 * @returns The configuration with the correct env vars
 */
export default function readConfiguration() {
  const envVars = {
    clientId: process.env.CTP_CLIENT_ID,
    clientSecret: process.env.CTP_CLIENT_SECRET,
    projectKey: process.env.CTP_PROJECT_KEY,
    scope: process.env.CTP_SCOPE || undefined,
    apiUrl: process.env.CTP_API_URL,
    authUrl: process.env.CTP_AUTH_URL,
    customTypeKey:
      process.env.CTP_CUSTOM_TYPE_KEY || DEFAULT_CTP_CUSTOM_TYPE_KEY,
  };

  const validationErrors = getValidateMessages(envValidators, envVars);

  if (validationErrors.length) {
    throw new CustomError(
      'InvalidEnvironmentVariablesError',
      'Invalid Environment Variables please check your .env file',
      validationErrors
    );
  }

  return envVars;
}
