import { describe, expect, it } from '@jest/globals';
import { diagnose } from '../../src/extension/diagnosis.js';
import { describeStripeKey } from '../../src/utils/startup.diagnostics.js';
import { OUTCOME, REASON } from '../../src/extension/reasons.js';

const stripe = (props) => Object.assign(new Error('stripe says no'), props);

describe('diagnose', () => {
  it.each([
    [
      { type: 'StripeAuthenticationError', statusCode: 401 },
      REASON.STRIPE_AUTHENTICATION,
      OUTCOME.FAILED,
    ],
    [
      { type: 'StripePermissionError', statusCode: 403 },
      REASON.STRIPE_PERMISSION,
      OUTCOME.FAILED,
    ],
    [
      { type: 'StripeInvalidRequestError', code: 'stripe_tax_inactive' },
      REASON.STRIPE_TAX_INACTIVE,
      OUTCOME.FAILED,
    ],
    [
      {
        type: 'StripeInvalidRequestError',
        code: 'customer_tax_location_invalid',
      },
      REASON.STRIPE_TAX_LOCATION_INVALID,
      OUTCOME.REJECTED,
    ],
    [
      { type: 'StripeRateLimitError', statusCode: 429 },
      REASON.STRIPE_RATE_LIMIT,
      OUTCOME.FAILED,
    ],
  ])('classifies Stripe error %j', (props, reason, outcome) => {
    const d = diagnose(stripe(props));
    expect(d.reason).toEqual(reason);
    expect(d.outcome).toEqual(outcome);
  });

  it.each([
    [401, REASON.COMMERCETOOLS_AUTHENTICATION],
    [403, REASON.COMMERCETOOLS_PERMISSION],
    [404, REASON.COMMERCETOOLS_NOT_FOUND],
    [409, REASON.COMMERCETOOLS_CONFLICT],
    [503, REASON.COMMERCETOOLS_UNAVAILABLE],
  ])('classifies commercetools status %s', (statusCode, reason) => {
    expect(diagnose(stripe({ statusCode })).reason).toEqual(reason);
  });

  it('classifies anything else as unexpected', () => {
    expect(diagnose(new TypeError('boom')).reason).toEqual(
      REASON.UNEXPECTED_ERROR
    );
  });
});

describe('describeStripeKey', () => {
  it('never exposes the key and recognises its kind and mode', () => {
    expect(describeStripeKey('rk_test_abc')).toMatchObject({
      kind: 'restricted',
      mode: 'test',
    });
    expect(
      JSON.stringify(describeStripeKey('rk_live_secretvalue'))
    ).not.toMatch(/secretvalue/);
    expect(describeStripeKey('sk_live_x').kind).toEqual('secret');
    expect(describeStripeKey('').kind).toEqual('missing');
    expect(describeStripeKey('nonsense').kind).toEqual('unrecognized');
  });
});
