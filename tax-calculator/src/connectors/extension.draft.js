import _ from 'lodash';
import { EXTENSION_TRIGGER_RESOURCE_TYPE_ID } from '../constants/extension.constants.js';
import extensionTemplate from './../../resources/api-extension.json' with { type: 'json' };

/**
 * Build the API Extension draft. The trigger is built in code, rather than templated into the
 * JSON, so that a condition containing quotes does not have to be escaped.
 */
export function buildExtensionDraft(
  ctpTaxCalculatorExtensionKey,
  ctpExtensionBaseUrl,
  { actions, condition }
) {
  const draft = JSON.parse(
    _.template(JSON.stringify(extensionTemplate))({
      ctpTaxCalculatorExtensionKey,
      ctpExtensionBaseUrl,
    })
  );
  draft.triggers = [
    {
      resourceTypeId: EXTENSION_TRIGGER_RESOURCE_TYPE_ID,
      actions,
      condition,
    },
  ];
  return draft;
}
