import { DEFAULT_CTP_CUSTOM_TYPE_KEY } from '../constants/custom.type.constants.js';
import {
  DEFAULT_EXTENSION_TRIGGER_ACTIONS,
  DEFAULT_EXTENSION_TRIGGER_CONDITION,
} from '../constants/extension.constants.js';
import CustomError from '../errors/custom.error.js';
import envValidators from '../validators/env-var.validators.js';
import { getValidateMessages } from '../validators/helpers.validators.js';

/**
 * Read the configuration env vars
 * (Add yours accordingly)
 *
 * @returns The configuration with the correct env vars
 */

function readConfiguration() {
  const envVars = {
    clientId: process.env.CTP_CLIENT_ID,
    clientSecret: process.env.CTP_CLIENT_SECRET,
    projectKey: process.env.CTP_PROJECT_KEY,
    scope: process.env.CTP_SCOPE || undefined,
    apiUrl: process.env.CTP_API_URL,
    authUrl: process.env.CTP_AUTH_URL,
    customTypeKey:
      process.env.CTP_CUSTOM_TYPE_KEY || DEFAULT_CTP_CUSTOM_TYPE_KEY,
    extensionTriggerActions: (
      process.env.CTP_EXTENSION_TRIGGER_ACTIONS ||
      DEFAULT_EXTENSION_TRIGGER_ACTIONS
    )
      .split(',')
      .map((action) => action.trim())
      .filter(Boolean),
    extensionTriggerCondition:
      process.env.CTP_EXTENSION_TRIGGER_CONDITION ||
      DEFAULT_EXTENSION_TRIGGER_CONDITION,
    stripeRestrictedApiKey: process.env.STRIPE_RESTRICTED_API_KEY,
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

export default {
  readConfiguration,
};
