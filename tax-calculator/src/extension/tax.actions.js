import ConnectorError from '../errors/connector.error.js';
import { REASON } from './reasons.js';

const DEFAULT_TAX_NAME = 'Tax';

const ZERO_TAX_HINTS = {
  not_collecting:
    'Stripe is not collecting tax for this location: add a tax registration for it (Stripe Dashboard > Tax > Registrations).',
  not_supported: 'Stripe Tax does not support this location.',
};

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

/**
 * Combine the tax rates of a line item into one commercetools tax rate. Stripe can split the tax of
 * a line into several jurisdictions (state, county, city...), each with its own percentage.
 * commercetools wants the rate as a fraction between 0 and 1, Stripe gives percentages.
 */
export function buildTaxRate(breakdown, fallbackCountry) {
  const details = (Array.isArray(breakdown) ? breakdown : [])
    .map((entry) => entry?.tax_rate_details)
    .filter(Boolean);

  const percentage = details.reduce(
    (sum, detail) => sum + toNumber(detail.percentage_decimal),
    0
  );
  const names = [
    ...new Set(details.map((detail) => detail.tax_type).filter(Boolean)),
  ];
  const taxRate = {
    name: names.length > 0 ? names.join(' + ') : DEFAULT_TAX_NAME,
    amount: Number((percentage / 100).toFixed(6)),
    country:
      details.find((detail) => detail.country)?.country || fallbackCountry,
  };
  const state = details.find((detail) => detail.state)?.state;
  if (state) taxRate.state = state;
  return taxRate;
}

/**
 * Turn the Stripe calculation into setLineItemTaxAmount actions.
 * commercetools' totalGross is the gross total of the line (net + tax): the line amount plus the
 * tax for tax-exclusive lines, and just the amount when the tax is already included in it.
 */
export function buildLineItemTaxActions(calculation, fallbackCountry) {
  const lines = calculation?.line_items?.data;
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new ConnectorError(
      REASON.STRIPE_BAD_RESPONSE,
      `Stripe returned no line items for calculation ${calculation?.id}.`
    );
  }
  if (!calculation.currency) {
    throw new ConnectorError(
      REASON.STRIPE_BAD_RESPONSE,
      `Stripe returned no currency for calculation ${calculation.id}.`
    );
  }

  return lines.map((line) => {
    if (!line.reference) {
      throw new ConnectorError(
        REASON.STRIPE_BAD_RESPONSE,
        `Stripe returned a line item without reference in calculation ${calculation.id}.`
      );
    }
    const amount = toNumber(line.amount);
    const tax = toNumber(line.amount_tax);
    const breakdown = line.tax_breakdown ?? calculation.tax_breakdown;
    return {
      action: 'setLineItemTaxAmount',
      lineItemId: line.reference,
      externalTaxAmount: {
        totalGross: {
          currencyCode: calculation.currency.toUpperCase(),
          centAmount: line.tax_behavior === 'inclusive' ? amount : amount + tax,
        },
        taxRate: buildTaxRate(breakdown, fallbackCountry),
      },
    };
  });
}

/**
 * What Stripe calculated, for the logs. When the tax is zero, the taxability reasons of the lines
 * (not_collecting, product_exempt, customer_exempt, ...) say why, and a hint covers the common ones.
 */
export function summarizeCalculation(calculation) {
  const lines = calculation?.line_items?.data ?? [];
  const taxAmountExclusive = toNumber(calculation?.tax_amount_exclusive);
  const taxAmountInclusive = toNumber(calculation?.tax_amount_inclusive);
  const taxabilityReasons = [
    ...new Set(
      lines
        .flatMap((line) => line.tax_breakdown ?? [])
        .map((entry) => entry?.taxability_reason)
        .filter(Boolean)
    ),
  ];
  const zeroTax = taxAmountExclusive + taxAmountInclusive === 0;
  const hint = zeroTax
    ? (taxabilityReasons
        .map((reason) => ZERO_TAX_HINTS[reason])
        .find(Boolean) ??
      (taxabilityReasons.length > 0
        ? 'Stripe reports the lines as not taxable, see taxabilityReasons.'
        : undefined))
    : undefined;

  return {
    zeroTax,
    hint,
    details: {
      stripeCalculationId: calculation?.id,
      currency: calculation?.currency,
      taxAmountExclusive,
      taxAmountInclusive,
      stripeLineItemCount: lines.length,
      taxabilityReasons:
        taxabilityReasons.length > 0 ? taxabilityReasons : undefined,
    },
  };
}
