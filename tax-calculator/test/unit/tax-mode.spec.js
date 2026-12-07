import { expect, describe, it } from '@jest/globals';
import { buildTaxModeActions } from '../../src/controllers/tax.calculator.controller.js';
import { HTTP_STATUS_BAD_REQUEST } from '../../src/constants/http.status.constants.js';

describe('tax mode handling', () => {
  it('adds nothing when the cart already uses ExternalAmount', () => {
    expect(
      buildTaxModeActions({ taxMode: 'ExternalAmount', cartState: 'Frozen' })
    ).toEqual([]);
  });

  it.each(['Platform', 'External', 'Disabled', undefined])(
    'switches an active cart in %s tax mode to ExternalAmount',
    (taxMode) => {
      expect(buildTaxModeActions({ taxMode, cartState: 'Active' })).toEqual([
        { action: 'changeTaxMode', taxMode: 'ExternalAmount' },
      ]);
    }
  );

  it('rejects a frozen cart in another tax mode, since commercetools cannot change it', () => {
    let error;
    try {
      buildTaxModeActions({ taxMode: 'Platform', cartState: 'Frozen' });
    } catch (e) {
      error = e;
    }
    expect(error.statusCode).toEqual(HTTP_STATUS_BAD_REQUEST);
    expect(error.message).toMatch(/frozen/);
  });
});
