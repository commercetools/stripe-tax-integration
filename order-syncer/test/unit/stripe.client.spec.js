import { expect, describe, it } from '@jest/globals';
import { buildTransactionRequest } from '../../src/extensions/stripe/clients/client.js';

describe('buildTransactionRequest', () => {
  it('records the transaction of the calculation, with an idempotency key per order', () => {
    const request = buildTransactionRequest('order-1', {
      custom: { fields: { taxCalculationReference: 'taxcalc_1' } },
    });
    expect(request).toEqual({
      params: { calculation: 'taxcalc_1', reference: 'order-1' },
      options: { idempotencyKey: 'ct-order-order-1' },
    });
  });

  it('uses the same key for a redelivered message of the same order', () => {
    const cart = {
      custom: { fields: { taxCalculationReference: 'taxcalc_1' } },
    };
    expect(buildTransactionRequest('order-1', cart).options).toEqual(
      buildTransactionRequest('order-1', cart).options
    );
  });

  it.each([
    ['no cart', undefined],
    ['a cart without custom fields', {}],
    [
      'a cart with other custom fields only',
      { custom: { fields: { giftNote: 'hi' } } },
    ],
  ])(
    'returns nothing for %s, since the order was not taxed by the connector',
    (_name, cart) => {
      expect(buildTransactionRequest('order-1', cart)).toBeUndefined();
    }
  );
});
