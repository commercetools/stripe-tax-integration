// Defaults of the API Extension trigger, overridable with
// CTP_EXTENSION_TRIGGER_ACTIONS and CTP_EXTENSION_TRIGGER_CONDITION.
export const EXTENSION_TRIGGER_RESOURCE_TYPE_ID = 'cart';
export const DEFAULT_EXTENSION_TRIGGER_ACTIONS = 'Update';
export const DEFAULT_EXTENSION_TRIGGER_CONDITION =
  'taxMode="ExternalAmount" and cartState="Frozen"';
export const VALID_EXTENSION_TRIGGER_ACTIONS = ['Create', 'Update'];
