import { expect, describe, beforeAll, afterAll, it } from '@jest/globals';
import request from 'supertest';
import server from '../../src/index.js';
import {HTTP_STATUS_BAD_REQUEST, HTTP_STATUS_SUCCESS_ACCEPTED} from '../../src/constants/http.status.constants.js';
import { createApiRoot } from "../../src/clients/create.client.js";
import cartRequestPayload from "./../../resources/cartRequest.json" with { type: 'json' };

/** Reminder : Please put mandatory environment variables in the settings of your github repository **/

// The cart calculation test calls a real API, so it needs credentials.
// Locally it is skipped when they are missing. In CI (CI=true) a missing repository variable or secret
// fails the suite with the list of missing variables, instead of skipping or returning an opaque 500.
const requiredEnv = [
  'CTP_PROJECT_KEY',
  'CTP_CLIENT_ID',
  'CTP_CLIENT_SECRET',
  'CTP_API_URL',
  'CTP_AUTH_URL',
  'STRIPE_RESTRICTED_API_KEY',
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

describe('Test tax-calculator.controller.js', () => {
  it(`When resource identifier is absent in URL, it should return 404 http status`, async () => {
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
    response = await request(server).post(`/taxCalculator`).send(payload);

    expect(response).toBeDefined();
    expect(response.statusCode).toEqual(HTTP_STATUS_BAD_REQUEST);
  });

  it(`When payload body exists without correct cart information, it should returns 400 http status`, async () => {
    let response = {};
    let payload = {};
    response = await request(server).post(`/taxCalculator`).send(payload);

    expect(response).toBeDefined();
    expect(response.statusCode).toEqual(HTTP_STATUS_BAD_REQUEST);
  });

  itWithCredentials(`When payload body exists with correct cart information, 
                it should returns actionItems to update the cart`, async () => {
    let response = {};

    response = await request(server).post(`/taxCalculator`).send(cartRequestPayload);

    expect(response).toBeDefined();
    expect(response.statusCode).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
    expect(response.body.actions).toBeDefined();
  });



  // Disabled because Needs Environment variables and update the cartId from your CTP project
  xit(`Test against CTP Project`, async () => {
    let response = {};
    const {  body: cartRequestPayload } = await createApiRoot()
        .carts()
        .withId({ID: 'a29b2d3d-42a4-444d-8666-3b385e9a967c'})
        .get()
        .execute();

    response = await request(server).post(`/taxCalculator`).send(cartRequestPayload);

    expect(response).toBeDefined();
    expect(response.statusCode).toEqual(HTTP_STATUS_SUCCESS_ACCEPTED);
    expect(response.body.amount_total).toEqual(cartRequestPayload.totalPrice.centAmount);
    expect(response.body.tax_breakdown[0].taxability_reason).toEqual('not_subject_to_tax');
  });


  afterAll(() => {
    // Enable the function below to close the application on server once all test cases are executed.

    if (server) {
      server.close();
    }
  });
});
