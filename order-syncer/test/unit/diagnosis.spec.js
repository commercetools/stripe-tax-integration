import { describe, expect, it } from '@jest/globals';
import { diagnose, REASON } from '../../src/utils/diagnosis.util.js';
import { describeStripeKey } from '../../src/utils/startup.diagnostics.js';

const err = (props) => Object.assign(new Error('boom'), props);

describe('diagnose', () => {
  it.each([
    [
      { type: 'StripeAuthenticationError', statusCode: 401 },
      REASON.STRIPE_AUTHENTICATION,
    ],
    [
      { type: 'StripePermissionError', statusCode: 403 },
      REASON.STRIPE_PERMISSION,
    ],
    [
      {
        type: 'StripeInvalidRequestError',
        code: 'resource_missing',
        statusCode: 404,
      },
      REASON.STRIPE_CALCULATION_INVALID,
    ],
    [{ statusCode: 403 }, REASON.COMMERCETOOLS_PERMISSION],
    [{ statusCode: 404 }, REASON.COMMERCETOOLS_NOT_FOUND],
    [{ statusCode: 409 }, REASON.COMMERCETOOLS_CONFLICT],
    [{ statusCode: 503 }, REASON.COMMERCETOOLS_UNAVAILABLE],
    [{}, REASON.UNEXPECTED_ERROR],
  ])('classifies %j', (props, reason) => {
    expect(diagnose(err(props)).reason).toEqual(reason);
  });

  it('looks through a CustomError wrapping the original error', () => {
    const wrapped = Object.assign(new Error('wrapped'), {
      errors: err({ type: 'StripePermissionError', statusCode: 403 }),
    });
    expect(diagnose(wrapped).reason).toEqual(REASON.STRIPE_PERMISSION);
  });

  it('recognises a missing Stripe key', () => {
    expect(
      diagnose(new Error('STRIPE_RESTRICTED_API_KEY is not provided.')).reason
    ).toEqual(REASON.STRIPE_KEY_MISSING);
  });
});

describe('describeStripeKey', () => {
  it('never exposes the key', () => {
    expect(describeStripeKey('rk_live_topsecret')).toEqual({
      kind: 'restricted',
      mode: 'live',
    });
    expect(describeStripeKey(undefined).kind).toEqual('missing');
    expect(describeStripeKey('x').kind).toEqual('unrecognized');
  });
});
