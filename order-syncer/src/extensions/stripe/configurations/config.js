export function loadConfig() {
  if (process.env.STRIPE_RESTRICTED_API_KEY) {
    return {
      stripeRestrictedApiKey: process.env.STRIPE_RESTRICTED_API_KEY,
    };
  } else {
    throw new Error('STRIPE_RESTRICTED_API_KEY is not provided.');
  }
}
