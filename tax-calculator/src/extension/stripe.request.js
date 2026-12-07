import _ from 'lodash';

/**
 * Map a commercetools Address to a Stripe address. commercetools uses postalCode, streetName,
 * streetNumber and additionalStreetInfo; empty values are left out.
 */
export function toStripeAddress(address) {
  const stripeAddress = {
    line1: [address.streetName, address.streetNumber].filter(Boolean).join(' '),
    line2: address.additionalStreetInfo,
    city: address.city,
    state: address.state || address.region,
    postal_code: address.postalCode,
    country: address.country,
  };
  return _.pickBy(stripeAddress, (value) => !_.isNil(value) && value !== '');
}

/**
 * Build the Stripe "create a tax calculation" request from a prepared cart (see cart.preparation.js).
 * The line item id is the reference, which is how the Stripe result is matched back to the cart.
 */
export function buildStripeCalculationRequest({
  address,
  currency,
  lineItems,
}) {
  return {
    currency: currency.toLowerCase(),
    customer_details: {
      address: toStripeAddress(address),
      address_source: 'shipping',
    },
    line_items: lineItems.map((lineItem) => ({
      amount: lineItem.totalPrice.centAmount,
      reference: lineItem.id,
    })),
    expand: ['line_items'],
  };
}
