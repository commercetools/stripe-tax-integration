import Stripe from 'stripe';
import { loadConfig } from '../configurations/config.js';
import { TAX_CALCULATION_REFERENCE_FIELD } from '../../../constants/connectors.constants.js';

var stripeClient;

function createClient() {
  const apiToken = loadConfig().stripeRestrictedApiKey;
  return new Stripe(apiToken);
}

export default async function createTaxTransaction(orderId, cart) {
  if (!stripeClient) stripeClient = createClient();

  const calculationId = cart?.custom?.fields?.[TAX_CALCULATION_REFERENCE_FIELD];
  if (calculationId) {
    const txnCreateFromCalculationParams = {
      calculation: calculationId,
      reference: orderId,
    };
    return await stripeClient.tax.transactions.createFromCalculation(
      txnCreateFromCalculationParams
    );
  } else {
    throw new Error('Missing calculation ID.');
  }
}
