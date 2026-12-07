import {
  optional,
  standardString,
  standardKey,
  standardUrl,
} from './helpers.validators.js';

import { VALID_EXTENSION_TRIGGER_ACTIONS } from '../constants/extension.constants.js';

/**
 * Create here your own validators
 */
const envValidators = [
  standardString(
    ['clientId'],
    {
      code: 'InValidClientId',
      message: 'Client id should be 24 characters.',
      referencedBy: 'environmentVariables',
    },
    { min: 24, max: 24 }
  ),

  standardString(
    ['clientSecret'],
    {
      code: 'InvalidClientSecret',
      message: 'Client secret should be 32 characters.',
      referencedBy: 'environmentVariables',
    },
    { min: 32, max: 32 }
  ),

  standardKey(['projectKey'], {
    code: 'InvalidProjectKey',
    message: 'Project key should be a valid string.',
    referencedBy: 'environmentVariables',
  }),

  optional(standardString)(
    ['scope'],
    {
      code: 'InvalidScope',
      message: 'Scope should be at least 2 characters long.',
      referencedBy: 'environmentVariables',
    },
    { min: 2, max: undefined }
  ),

  standardKey(['customTypeKey'], {
    code: 'InvalidCustomTypeKey',
    message: 'CTP_CUSTOM_TYPE_KEY should be a valid type key.',
    referencedBy: 'environmentVariables',
  }),

  [
    ['extensionTriggerActions'],
    [
      [
        (actions) =>
          Array.isArray(actions) &&
          actions.length > 0 &&
          actions.every((action) =>
            VALID_EXTENSION_TRIGGER_ACTIONS.includes(action)
          ),
        {
          code: 'InvalidExtensionTriggerActions',
          message: `CTP_EXTENSION_TRIGGER_ACTIONS should be a comma separated list of: ${VALID_EXTENSION_TRIGGER_ACTIONS.join(
            ', '
          )}.`,
          referencedBy: 'environmentVariables',
        },
      ],
    ],
  ],

  standardString(
    ['extensionTriggerCondition'],
    {
      code: 'InvalidExtensionTriggerCondition',
      message: 'CTP_EXTENSION_TRIGGER_CONDITION should not be empty.',
      referencedBy: 'environmentVariables',
    },
    { min: 1, max: undefined }
  ),

  standardUrl(['apiUrl'], {
    code: 'InvalidApiUrl',
    message: 'CTP_API_URL should be a valid http(s) URL.',
    referencedBy: 'environmentVariables',
  }),

  standardUrl(['authUrl'], {
    code: 'InvalidAuthUrl',
    message: 'CTP_AUTH_URL should be a valid http(s) URL.',
    referencedBy: 'environmentVariables',
  }),
];

export default envValidators;
