import { expect, describe, it } from '@jest/globals';
import { taxHandler } from '../../src/controllers/tax.calculator.controller.js';

// Only the paths that finish before Stripe is called: no network or credentials needed
const run = async (body) => {
  const result = {};
  const response = {
    status(code) {
      result.status = code;
      return this;
    },
    send(payload) {
      result.body = payload;
      return this;
    },
  };
  await taxHandler({ body }, response);
  return result;
};

const address = { country: 'DE', postalCode: '10115' };
const cart = (overrides = {}) => ({
  id: 'cart-1',
  cartState: 'Active',
  taxMode: 'ExternalAmount',
  shippingMode: 'Single',
  shippingAddress: address,
  totalPrice: { currencyCode: 'EUR', centAmount: 100 },
  lineItems: [{ id: 'li-1', totalPrice: { centAmount: 100 } }],
  ...overrides,
});
const withCart = (obj) => ({ resource: { obj } });

describe('taxHandler responses', () => {
  it.each([
    ['no body', undefined],
    ['an empty body', {}],
    ['a body without a cart', { resource: {} }],
  ])(
    'answers %s with a 400 in the Extension error format',
    async (_name, body) => {
      const { status, body: payload } = await run(body);
      expect(status).toEqual(400);
      expect(payload.errors[0]).toEqual({
        code: 'InvalidInput',
        message: 'Missing cart information in the request body.',
      });
    }
  );

  it.each([
    ['no shipping address', { shippingAddress: undefined }],
    [
      'Multiple shipping without shipping',
      { shippingMode: 'Multiple', shipping: undefined },
    ],
    ['no line items', { lineItems: [] }],
  ])(
    'answers an active cart with %s with 200 and no actions',
    async (_name, overrides) => {
      const { status, body } = await run(withCart(cart(overrides)));
      expect(status).toEqual(200);
      expect(body).toEqual({ actions: [] });
    }
  );

  it('rejects a frozen cart without a shipping address with a 400', async () => {
    const { status, body } = await run(
      withCart(cart({ cartState: 'Frozen', shippingAddress: undefined }))
    );
    expect(status).toEqual(400);
    expect(body.errors[0].code).toEqual('InvalidOperation');
    expect(body.errors[0].message).toMatch(/shipping address/);
  });

  it('rejects a cart that ships to several different addresses', async () => {
    const { status, body } = await run(
      withCart(
        cart({
          shippingMode: 'Multiple',
          shipping: [
            { shippingAddress: address },
            { shippingAddress: { ...address, postalCode: '80331' } },
          ],
        })
      )
    );
    expect(status).toEqual(400);
    expect(body.errors[0].message).toMatch(/several different addresses/);
  });

  it('rejects a frozen cart that is not in the ExternalAmount tax mode with the reason', async () => {
    const { status, body } = await run(
      withCart(cart({ cartState: 'Frozen', taxMode: 'Platform' }))
    );
    expect(status).toEqual(400);
    expect(body.errors[0].message).toMatch(/frozen/);
  });

  it('names the offending line item of a malformed cart', async () => {
    const { status, body } = await run(
      withCart(cart({ lineItems: [{ id: 'li-7' }] }))
    );
    expect(status).toEqual(400);
    expect(body.errors[0].message).toMatch(/li-7/);
  });
});
