import { expect, describe, it } from '@jest/globals';
import {
  buildStripeCalculationRequest,
  toStripeAddress,
} from '../../src/extension/stripe.request.js';

describe('toStripeAddress', () => {
  it('maps the commercetools address fields, including postalCode', () => {
    expect(
      toStripeAddress({
        country: 'US',
        streetName: 'Fifth Ave',
        streetNumber: '920',
        additionalStreetInfo: 'Suite 4',
        city: 'Seattle',
        state: 'WA',
        postalCode: '98104',
      })
    ).toEqual({
      line1: 'Fifth Ave 920',
      line2: 'Suite 4',
      city: 'Seattle',
      state: 'WA',
      postal_code: '98104',
      country: 'US',
    });
  });

  it('leaves out missing and empty values, and falls back to region for the state', () => {
    expect(
      toStripeAddress({ country: 'DE', streetName: '', region: 'Bavaria' })
    ).toEqual({
      state: 'Bavaria',
      country: 'DE',
    });
  });

  it('does not read the snake_case postal_code that commercetools does not use', () => {
    expect(toStripeAddress({ country: 'DE', postal_code: '12345' })).toEqual({
      country: 'DE',
    });
  });
});

describe('buildStripeCalculationRequest', () => {
  it('builds the calculation request with the line item id as reference', () => {
    const request = buildStripeCalculationRequest({
      address: { country: 'DE', postalCode: '10115' },
      currency: 'EUR',
      lineItems: [
        { id: 'li-1', totalPrice: { centAmount: 3450 } },
        { id: 'li-2', totalPrice: { centAmount: 100 } },
      ],
    });
    expect(request).toEqual({
      currency: 'eur',
      customer_details: {
        address: { postal_code: '10115', country: 'DE' },
        address_source: 'shipping',
      },
      line_items: [
        { amount: 3450, reference: 'li-1' },
        { amount: 100, reference: 'li-2' },
      ],
      expand: ['line_items'],
    });
  });
});
