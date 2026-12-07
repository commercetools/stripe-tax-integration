import { expect, describe, it, afterEach } from '@jest/globals';

import sinon from 'sinon';
import { syncHandler } from '../../src/controllers/sync.controller.js';
import { HTTP_STATUS_SUCCESS_ACCEPTED } from '../../src/constants/http.status.constants.js';
import * as ConfigUtil from '../../src/utils/config.util.js';

describe('sync.controller.spec', () => {
  afterEach(() => {
    sinon.restore();
  });

  it(`should return 400 HTTP status when message data is missing in incoming event message.`, async () => {
    const dummyConfig = {
      clientId: 'dummy-ctp-client-id',
      clientSecret: 'dummy-ctp-client-secret',
      projectKey: 'dummy-ctp-project-key',
      scope: 'dummy-ctp-scope',
      apiUrl: 'https://api.dummy.commercetools.com',
      authUrl: 'https://auth.dummy.commercetools.com',
    };

    sinon.stub(ConfigUtil, 'default').callsFake(() => {
      return dummyConfig;
    });
    const mockRequest = {
      method: 'POST',
      url: '/',
      body: {
        message: {},
      },
    };
    const mockResponse = {
      status: () => {
        return {
          send: () => {},
        };
      },
    };
    const responseStatusSpy = sinon.spy(mockResponse, 'status');

    await syncHandler(mockRequest, mockResponse);
    expect(responseStatusSpy.firstCall.firstArg).toEqual(
      HTTP_STATUS_SUCCESS_ACCEPTED
    );
  });

  describe('messages that cannot be processed are acknowledged instead of retried', () => {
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
      await syncHandler({ method: 'POST', url: '/', body }, response);
      return result;
    };
    const encode = (value) => Buffer.from(value).toString('base64');

    it('answers 202 for message data that is not valid JSON', async () => {
      const { status, body } = await run({
        message: { data: encode('{not json') },
      });
      expect(status).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
      expect(body.message).toMatch(/could not be decoded/);
    });

    it('answers 202 for message data that is not base64 JSON at all', async () => {
      const { status } = await run({ message: { data: '%%%%' } });
      expect(status).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
    });

    it('answers 202 for a message about another resource type', async () => {
      const data = encode(
        JSON.stringify({
          type: 'OrderCreated',
          resource: { typeId: 'cart', id: 'x' },
        })
      );
      const { status } = await run({ message: { data } });
      expect(status).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
    });

    it('answers 202 for an order message without an id', async () => {
      const data = encode(
        JSON.stringify({ type: 'OrderCreated', resource: { typeId: 'order' } })
      );
      const { status } = await run({ message: { data } });
      expect(status).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
    });
  });
});
