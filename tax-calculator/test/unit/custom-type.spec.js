import { expect, describe, it, afterEach } from '@jest/globals';
import sinon from 'sinon';
import { buildCalculationReferenceAction } from '../../src/controllers/tax.calculator.controller.js';
import configUtil from '../../src/utils/config.util.js';
import { HTTP_STATUS_BAD_REQUEST } from '../../src/constants/http.status.constants.js';

describe('custom type handling on the cart', () => {
  afterEach(() => {
    sinon.restore();
  });

  const stubConfig = (customTypeKey = 'merchant-cart-type') =>
    sinon.stub(configUtil, 'readConfiguration').returns({ customTypeKey });

  it('sets the custom type when the cart has none', async () => {
    stubConfig();
    const action = await buildCalculationReferenceAction({}, 'taxcalc_1');
    expect(action).toEqual({
      action: 'setCustomType',
      type: { key: 'merchant-cart-type', typeId: 'type' },
      fields: { taxCalculationReference: 'taxcalc_1' },
    });
  });

  it('only sets the field, keeping existing custom fields, when the cart already uses the configured type', async () => {
    stubConfig();
    const cart = {
      custom: {
        type: { typeId: 'type', id: 'type-id-1' },
        fields: { giftNote: 'hi' },
      },
    };
    const action = await buildCalculationReferenceAction(
      cart,
      'taxcalc_1',
      async (key) => {
        expect(key).toEqual('merchant-cart-type');
        return 'type-id-1';
      }
    );
    expect(action).toEqual({
      action: 'setCustomField',
      name: 'taxCalculationReference',
      value: 'taxcalc_1',
    });
  });

  it('rejects carts that use a different custom type instead of overwriting it', async () => {
    stubConfig();
    const cart = {
      custom: { type: { typeId: 'type', id: 'other-type-id' }, fields: {} },
    };
    await expect(
      buildCalculationReferenceAction(
        cart,
        'taxcalc_1',
        async () => 'type-id-1'
      )
    ).rejects.toMatchObject({ statusCode: HTTP_STATUS_BAD_REQUEST });
  });
});
