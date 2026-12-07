import { expect, describe, it } from '@jest/globals';
import { toExtensionResponse } from '../../src/extension/response.js';
import ExtensionError from '../../src/errors/extension.error.js';

describe('toExtensionResponse', () => {
  it('answers a validation failure with a 400 and the errors array commercetools expects', () => {
    const { status, body } = toExtensionResponse(
      new ExtensionError('InvalidInput', 'No id.', { field: 'lineItems[0].id' })
    );
    expect(status).toEqual(400);
    expect(body).toEqual({
      errors: [
        {
          code: 'InvalidInput',
          message: 'No id.',
          extensionExtraInfo: { field: 'lineItems[0].id' },
        },
      ],
    });
  });

  it('omits extensionExtraInfo when there is none', () => {
    const { body } = toExtensionResponse(
      new ExtensionError('InvalidOperation', 'Nope.')
    );
    expect(body.errors[0]).toEqual({
      code: 'InvalidOperation',
      message: 'Nope.',
    });
  });

  it('turns an unrecognised Stripe tax location into a 400 with the Stripe message', () => {
    const stripeError = Object.assign(
      new Error('The address could not be recognized.'),
      {
        type: 'StripeInvalidRequestError',
        code: 'customer_tax_location_invalid',
      }
    );
    const { status, body } = toExtensionResponse(stripeError);
    expect(status).toEqual(400);
    expect(body.errors[0].code).toEqual('InvalidInput');
    expect(body.errors[0].message).toMatch(
      /The address could not be recognized/
    );
  });

  it.each([
    [
      'a Stripe authentication error',
      Object.assign(new Error('Invalid API Key'), {
        statusCode: 401,
        headers: { 'request-id': 'req_1' },
      }),
    ],
    [
      'a commercetools error',
      Object.assign(new Error('Not found'), { statusCode: 404 }),
    ],
    [
      'a TypeError',
      new TypeError("Cannot read properties of undefined (reading 'x')"),
    ],
  ])('sanitizes %s into a 500 that does not leak details', (_name, error) => {
    const { status, body } = toExtensionResponse(error);
    expect(status).toEqual(500);
    expect(JSON.stringify(body)).not.toMatch(
      /req_1|Invalid API Key|Cannot read|Not found/
    );
  });
});
