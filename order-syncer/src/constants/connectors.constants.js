export const MESSAGE_TYPE = ['OrderCreated'];
export const NOTIFICATION_TYPE_RESOURCE_CREATED = 'ResourceCreated';
export const CTP_ORDER_CHANGE_SUBSCRIPTION_KEY =
  'ct-connect-tax-integration-order-change-subscription';
// Key of the custom type holding the Stripe references on carts and orders.
// Merchants can point CTP_CUSTOM_TYPE_KEY to an existing type to extend it instead.
export const DEFAULT_CTP_CUSTOM_TYPE_KEY = 'stripe-tax';
export const TAX_CALCULATION_REFERENCE_FIELD = 'taxCalculationReference';
export const TAX_TRANSACTION_REFERENCE_FIELD = 'taxTransactionReference';
