import { expect, describe, it } from '@jest/globals';
import { ensureCustomType } from '../../src/connectors/action.js';

// Minimal fake of the commercetools apiRoot for the types endpoint
const fakeApiRoot = (existingType) => {
  const calls = { created: [], updated: [] };
  const apiRoot = {
    types: () => ({
      get: () => ({
        execute: async () => ({
          body: { results: existingType ? [existingType] : [] },
        }),
      }),
      post: ({ body }) => ({
        execute: async () => calls.created.push(body),
      }),
      withKey: ({ key }) => ({
        post: ({ body }) => ({
          execute: async () => calls.updated.push({ key, ...body }),
        }),
      }),
    }),
  };
  return { apiRoot, calls };
};

const stringField = (name) => ({ name, type: { name: 'String' } });

describe('ensureCustomType', () => {
  it('creates the type when it does not exist', async () => {
    const { apiRoot, calls } = fakeApiRoot(undefined);
    await ensureCustomType(apiRoot, 'stripe-tax');
    expect(calls.created).toHaveLength(1);
    expect(calls.created[0].key).toEqual('stripe-tax');
    expect(calls.created[0].resourceTypeIds).toEqual(['order']);
    expect(calls.created[0].fieldDefinitions.map((f) => f.name)).toEqual([
      'taxCalculationReference',
      'taxTransactionReference',
    ]);
  });

  it('adds only the missing fields to an existing type', async () => {
    const { apiRoot, calls } = fakeApiRoot({
      key: 'merchant-cart-type',
      version: 7,
      resourceTypeIds: ['order'],
      fieldDefinitions: [
        stringField('giftNote'),
        stringField('taxCalculationReference'),
      ],
    });
    await ensureCustomType(apiRoot, 'merchant-cart-type');
    expect(calls.created).toHaveLength(0);
    expect(calls.updated).toHaveLength(1);
    expect(calls.updated[0].version).toEqual(7);
    expect(calls.updated[0].actions).toHaveLength(1);
    expect(calls.updated[0].actions[0].action).toEqual('addFieldDefinition');
    expect(calls.updated[0].actions[0].fieldDefinition.name).toEqual(
      'taxTransactionReference'
    );
  });

  it('does nothing when the existing type already has both fields', async () => {
    const { apiRoot, calls } = fakeApiRoot({
      key: 'merchant-cart-type',
      version: 2,
      resourceTypeIds: ['order'],
      fieldDefinitions: [
        stringField('taxCalculationReference'),
        stringField('taxTransactionReference'),
      ],
    });
    await ensureCustomType(apiRoot, 'merchant-cart-type');
    expect(calls.created).toHaveLength(0);
    expect(calls.updated).toHaveLength(0);
  });

  it('fails clearly when the existing type does not apply to carts/orders', async () => {
    const { apiRoot } = fakeApiRoot({
      key: 'customer-type',
      version: 1,
      resourceTypeIds: ['customer'],
      fieldDefinitions: [],
    });
    await expect(ensureCustomType(apiRoot, 'customer-type')).rejects.toThrow(
      /does not apply to carts and orders/
    );
  });

  it('fails when an existing field has an incompatible type', async () => {
    const { apiRoot } = fakeApiRoot({
      key: 'merchant-cart-type',
      version: 1,
      resourceTypeIds: ['order'],
      fieldDefinitions: [
        { name: 'taxCalculationReference', type: { name: 'Number' } },
      ],
    });
    await expect(
      ensureCustomType(apiRoot, 'merchant-cart-type')
    ).rejects.toThrow(/already defines field/);
  });
});
