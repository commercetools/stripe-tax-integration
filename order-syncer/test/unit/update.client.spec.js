import { expect, describe, it } from '@jest/globals';
import {
  updateOrderTaxTxn,
  MAX_UPDATE_ATTEMPTS,
} from '../../src/clients/update.client.js';
import CustomError from '../../src/errors/custom.error.js';

const conflict = () =>
  Object.assign(new Error('ConcurrentModification'), { statusCode: 409 });

// Fake of the dependencies: the n-th post call fails or succeeds according to `results`
const fakes = (results) => {
  const calls = { versions: [], posts: 0 };
  let version = 0;
  return {
    calls,
    dependencies: {
      getOrder: async () => ({ id: 'order-1', version: ++version }),
      createApiRoot: () => ({
        orders: () => ({
          withId: () => ({
            post: ({ body }) => ({
              execute: async () => {
                calls.versions.push(body.version);
                const result = results[calls.posts++];
                if (result instanceof Error) throw result;
                return result;
              },
            }),
          }),
        }),
      }),
    },
  };
};

describe('updateOrderTaxTxn', () => {
  it('updates the order with its current version', async () => {
    const { dependencies, calls } = fakes([{ body: 'ok' }]);
    await expect(
      updateOrderTaxTxn('txn_1', 'order-1', dependencies)
    ).resolves.toEqual({ body: 'ok' });
    expect(calls.versions).toEqual([1]);
  });

  it('reads the order again and retries when it was modified in between', async () => {
    const { dependencies, calls } = fakes([
      conflict(),
      conflict(),
      { body: 'ok' },
    ]);
    await expect(
      updateOrderTaxTxn('txn_1', 'order-1', dependencies)
    ).resolves.toEqual({ body: 'ok' });
    expect(calls.versions).toEqual([1, 2, 3]);
  });

  it('gives up after the maximum number of attempts', async () => {
    const { dependencies, calls } = fakes([
      conflict(),
      conflict(),
      conflict(),
      conflict(),
    ]);
    await expect(
      updateOrderTaxTxn('txn_1', 'order-1', dependencies)
    ).rejects.toBeInstanceOf(CustomError);
    expect(calls.posts).toEqual(MAX_UPDATE_ATTEMPTS);
  });

  it('does not retry other errors', async () => {
    const { dependencies, calls } = fakes([
      Object.assign(new Error('boom'), { statusCode: 400 }),
    ]);
    await expect(
      updateOrderTaxTxn('txn_1', 'order-1', dependencies)
    ).rejects.toMatchObject({ statusCode: 202, message: 'boom' });
    expect(calls.posts).toEqual(1);
  });
});
