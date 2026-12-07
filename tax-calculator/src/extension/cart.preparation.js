import _ from 'lodash';
import ExtensionError, {
  EXTENSION_ERROR_CODE_INVALID_INPUT,
  EXTENSION_ERROR_CODE_INVALID_OPERATION,
} from '../errors/extension.error.js';
import { REASON } from './reasons.js';

const CART_STATE_FROZEN = 'Frozen';

/**
 * Pick the shipping address of the cart.
 * - Single shipping mode: the cart shipping address.
 * - Multiple shipping mode: the address of the shipping targets. Stripe calculates the tax for one
 *   destination, so the cart is rejected when the addresses differ.
 * Returns undefined when the cart has no shipping address yet.
 */
export function resolveShippingAddress(cart) {
  if (cart.shippingMode !== 'Multiple') {
    return cart.shippingAddress || undefined;
  }

  const addresses = (Array.isArray(cart.shipping) ? cart.shipping : [])
    .map((shipping) => shipping?.shippingAddress)
    .filter(Boolean);
  if (addresses.length === 0) return undefined;

  const [first, ...others] = addresses;
  if (
    others.some(
      (address) =>
        !_.isEqual(_.omit(address, 'id', 'key'), _.omit(first, 'id', 'key'))
    )
  ) {
    throw new ExtensionError(
      EXTENSION_ERROR_CODE_INVALID_OPERATION,
      'The cart ships to several different addresses, which is not supported: Stripe calculates the tax for a single destination address.',
      { shippingMode: cart.shippingMode },
      REASON.MULTIPLE_SHIPPING_ADDRESSES
    );
  }
  return first;
}

function validateLineItems(lineItems) {
  lineItems.forEach((lineItem, index) => {
    if (!lineItem?.id) {
      throw new ExtensionError(
        EXTENSION_ERROR_CODE_INVALID_INPUT,
        `lineItems[${index}] has no id.`,
        { field: `lineItems[${index}].id` },
        REASON.INVALID_LINE_ITEM
      );
    }
    if (!Number.isInteger(lineItem.totalPrice?.centAmount)) {
      throw new ExtensionError(
        EXTENSION_ERROR_CODE_INVALID_INPUT,
        `Line item ${lineItem.id} has no totalPrice.centAmount.`,
        { field: `lineItems[${index}].totalPrice.centAmount` },
        REASON.INVALID_LINE_ITEM
      );
    }
  });
}

/**
 * Check that the cart holds what is needed to calculate its tax.
 *
 * Returns `{ skip: { reason, message } }` when the cart is not ready to be taxed yet (nothing to
 * tax, or no shipping address yet on an active cart): the Extension then answers without actions.
 * commercetools does not let a cart in the ExternalAmount tax mode be ordered until its tax amounts
 * are set, so skipping cannot let an untaxed cart through. A frozen cart is at the final checkout
 * stage, so a missing address there is rejected instead.
 *
 * Otherwise returns `{ address, currency, lineItems }`. Throws an ExtensionError (a 400) when the
 * cart is malformed.
 */
export function prepareTaxCalculation(cart) {
  if (!_.isPlainObject(cart)) {
    throw new ExtensionError(
      EXTENSION_ERROR_CODE_INVALID_INPUT,
      'The cart in the request body is not an object.',
      undefined,
      REASON.INVALID_CART
    );
  }

  const lineItems = Array.isArray(cart.lineItems) ? cart.lineItems : [];
  if (lineItems.length === 0) {
    return {
      skip: {
        reason: REASON.NO_LINE_ITEMS,
        message: 'The cart has no line items, so there is no tax to calculate.',
      },
    };
  }
  validateLineItems(lineItems);

  const address = resolveShippingAddress(cart);
  if (!address?.country) {
    const message = 'The cart has no shipping address (with a country) yet.';
    if (cart.cartState === CART_STATE_FROZEN) {
      throw new ExtensionError(
        EXTENSION_ERROR_CODE_INVALID_OPERATION,
        `${message} A frozen cart needs one to calculate its tax.`,
        { field: 'shippingAddress.country' },
        REASON.FROZEN_CART_NO_SHIPPING_ADDRESS
      );
    }
    return { skip: { reason: REASON.NO_SHIPPING_ADDRESS, message } };
  }

  const currency = cart.totalPrice?.currencyCode;
  if (!currency) {
    throw new ExtensionError(
      EXTENSION_ERROR_CODE_INVALID_INPUT,
      'The cart has no totalPrice.currencyCode.',
      { field: 'totalPrice.currencyCode' },
      REASON.MISSING_CURRENCY
    );
  }

  return { address, currency, lineItems };
}
