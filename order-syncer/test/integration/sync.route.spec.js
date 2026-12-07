import { expect, describe, beforeAll, afterAll, it } from '@jest/globals';
import request from 'supertest';
import server from '../../src/index.js';
import { encodeJsonObject } from './utils/encoder.utils.js';
import { HTTP_STATUS_SUCCESS_ACCEPTED } from '../../src/constants/http.status.constants.js';
/** Reminder : Please put mandatory environment variables in the settings of your github repository **/

// The order lookup test calls a real API, so it needs credentials.
// Locally it is skipped when they are missing. In CI (CI=true) a missing repository variable or secret
// fails the suite with the list of missing variables, instead of skipping or returning an opaque 500.
const requiredEnv = [
  'CTP_PROJECT_KEY',
  'CTP_CLIENT_ID',
  'CTP_CLIENT_SECRET',
  'CTP_API_URL',
  'CTP_AUTH_URL',
];
const missingEnv = requiredEnv.filter((name) => !process.env[name]);
const itWithCredentials = missingEnv.length === 0 ? it : it.skip;
if (missingEnv.length > 0 && process.env.CI) {
  beforeAll(() => {
    throw new Error(
      `Missing environment variables (add them as repository variables or secrets): ${missingEnv.join(', ')}`
    );
  });
}

describe('Test sync.route.js', () => {
  it(`When resource identifier is absent in URL, it should returns 404 http status`, async () => {
    let response = {};
    // Send request to the connector application with following code snippet.

    response = await request(server).post(`/`);
    expect(response).toBeDefined();
    expect(response.statusCode).toEqual(404);
  });

  it(`When payload body does not exist, it should returns 400 http status`, async () => {
    let response = {};
    // Send request to the connector application with following code snippet.
    let payload = {};
    response = await request(server).post(`/orderSyncer`).send(payload);

    expect(response).toBeDefined();
    expect(response.statusCode).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
  });

  itWithCredentials(`When payload body exists without correct order ID, it should returns 202 http status`, async () => {
    let response = {};
    // Send request to the connector application with following code snippet.
    // Following incoming message data is an example. Please define incoming message based on resources identifer in your own Commercetools project
    const incomingMessageData = {
      notificationType: 'Message',
      resource: { typeId: 'order', id: 'dummy-product-id' },
      type: 'OrderCreated',
      resourceUserProvidedIdentifiers: { orderNumber: 'dummy-order-number' },
      version: 11,
      oldVersion: 10,
      modifiedAt: '2023-09-12T00:00:00.000Z',
    };

    const encodedMessageData = encodeJsonObject(incomingMessageData);
    let payload = {
      message: {
        data: encodedMessageData,
      },
    };
    response = await request(server).post(`/orderSyncer`).send(payload);

    expect(response).toBeDefined();
    expect(response.statusCode).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
  });

  afterAll(() => {
    // Enable the function below to close the application on server once all test cases are executed.

    if (server) {
      server.close();
    }
  });
});
