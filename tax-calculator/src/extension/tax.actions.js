const DEFAULT_TAX_NAME = 'Tax';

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
    throw new Error(
      `Stripe returned no line items for calculation ${calculation?.id}.`
    );
  }
  if (!calculation.currency) {
    throw new Error(
      `Stripe returned no currency for calculation ${calculation.id}.`
    );
  }

  return lines.map((line) => {
    if (!line.reference) {
      throw new Error(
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
