import { expect, describe, it } from '@jest/globals';
import {
  prepareTaxCalculation,
  resolveShippingAddress,
} from '../../src/extension/cart.preparation.js';
import ExtensionError from '../../src/errors/extension.error.js';

const address = {
  country: 'DE',
  streetName: 'Main St',
  streetNumber: '1',
  postalCode: '10115',
  city: 'Berlin',
};

const cart = (overrides = {}) => ({
  id: 'cart-1',
  cartState: 'Active',
  shippingMode: 'Single',
  shippingAddress: address,
  totalPrice: { currencyCode: 'EUR', centAmount: 1000 },
  lineItems: [{ id: 'li-1', totalPrice: { centAmount: 1000 } }],
  ...overrides,
});

const thrown = (fn) => {
  try {
    fn();
  } catch (e) {
    return e;
  }
};

describe('prepareTaxCalculation', () => {
  it('prepares a complete cart', () => {
    const prepared = prepareTaxCalculation(cart());
    expect(prepared.address).toEqual(address);
    expect(prepared.currency).toEqual('EUR');
    expect(prepared.lineItems).toHaveLength(1);
    expect(prepared.skip).toBeUndefined();
  });

  it.each([
    ['null', null],
    ['a string', 'cart'],
    ['an array', []],
  ])('rejects a cart that is %s', (_name, value) => {
    expect(thrown(() => prepareTaxCalculation(value))).toBeInstanceOf(
      ExtensionError
    );
  });

  it.each([
    ['lineItems missing', { lineItems: undefined }],
    ['lineItems empty', { lineItems: [] }],
    ['lineItems not an array', { lineItems: 'x' }],
  ])('skips when %s', (_name, overrides) => {
    expect(prepareTaxCalculation(cart(overrides)).skip).toMatchObject({
      reason: 'NO_LINE_ITEMS',
      message: expect.stringMatching(/no line items/),
    });
  });

  it.each([
    ['no shippingAddress (Single)', { shippingAddress: undefined }],
    [
      'shippingAddress without country',
      { shippingAddress: { city: 'Berlin' } },
    ],
    [
      'Multiple without shipping',
      { shippingMode: 'Multiple', shipping: undefined },
    ],
    [
      'Multiple with empty shipping',
      { shippingMode: 'Multiple', shipping: [] },
    ],
    [
      'Multiple whose targets have no address',
      { shippingMode: 'Multiple', shipping: [{}] },
    ],
  ])('skips an active cart with %s', (_name, overrides) => {
    expect(prepareTaxCalculation(cart(overrides)).skip).toMatchObject({
      reason: 'NO_SHIPPING_ADDRESS',
      message: expect.stringMatching(/no shipping address/),
    });
  });

  it.each([
    ['no shippingAddress', { shippingAddress: undefined }],
    [
      'Multiple with empty shipping',
      { shippingMode: 'Multiple', shipping: [] },
    ],
  ])('rejects a frozen cart with %s', (_name, overrides) => {
    const error = thrown(() =>
      prepareTaxCalculation(cart({ cartState: 'Frozen', ...overrides }))
    );
    expect(error).toBeInstanceOf(ExtensionError);
    expect(error.code).toEqual('InvalidOperation');
    expect(error.statusCode).toEqual(400);
  });

  it.each([
    [
      'line item without id',
      { lineItems: [{ totalPrice: { centAmount: 1 } }] },
      /lineItems\[0\] has no id/,
    ],
    [
      'line item without totalPrice',
      { lineItems: [{ id: 'li-9' }] },
      /li-9 has no totalPrice\.centAmount/,
    ],
    [
      'line item with a non integer amount',
      { lineItems: [{ id: 'li-9', totalPrice: { centAmount: '10' } }] },
      /li-9/,
    ],
    ['no currency', { totalPrice: undefined }, /currencyCode/],
  ])(
    'rejects a cart with %s, naming the field',
    (_name, overrides, message) => {
      const error = thrown(() => prepareTaxCalculation(cart(overrides)));
      expect(error).toBeInstanceOf(ExtensionError);
      expect(error.message).toMatch(message);
      expect(error.extensionExtraInfo.field).toBeDefined();
    }
  );
});

describe('resolveShippingAddress', () => {
  const multi = (...addresses) => ({
    shippingMode: 'Multiple',
    shipping: addresses.map((shippingAddress) => ({
      shippingKey: 'k',
      shippingAddress,
    })),
  });

  it('uses the shared address of a Multiple cart, ignoring ids and keys', () => {
    const resolved = resolveShippingAddress(
      multi({ ...address, id: 'a1' }, { ...address, id: 'a2', key: 'other' })
    );
    expect(resolved.postalCode).toEqual('10115');
  });

  it('rejects a Multiple cart that ships to different addresses', () => {
    const error = thrown(() =>
      resolveShippingAddress(
        multi(address, { ...address, postalCode: '80331' })
      )
    );
    expect(error).toBeInstanceOf(ExtensionError);
    expect(error.message).toMatch(/several different addresses/);
  });

  it('treats a cart without shippingMode as Single', () => {
    expect(resolveShippingAddress({ shippingAddress: address })).toEqual(
      address
    );
  });
});
