import { expect, describe, it } from '@jest/globals';
import {
  buildLineItemTaxActions,
  buildTaxRate,
} from '../../src/extension/tax.actions.js';

const calculation = (lines, overrides = {}) => ({
  id: 'taxcalc_1',
  currency: 'eur',
  line_items: { data: lines },
  ...overrides,
});

const line = (overrides = {}) => ({
  reference: 'li-1',
  amount: 10000,
  amount_tax: 1900,
  tax_behavior: 'exclusive',
  tax_breakdown: [
    {
      tax_rate_details: {
        tax_type: 'vat',
        percentage_decimal: '19.0',
        country: 'DE',
      },
    },
  ],
  ...overrides,
});

describe('buildLineItemTaxActions', () => {
  it('sets the gross total (net + tax) and a 0-1 tax rate for tax-exclusive lines', () => {
    const [action] = buildLineItemTaxActions(calculation([line()]), 'DE');
    expect(action).toEqual({
      action: 'setLineItemTaxAmount',
      lineItemId: 'li-1',
      externalTaxAmount: {
        totalGross: { currencyCode: 'EUR', centAmount: 11900 },
        taxRate: { name: 'vat', amount: 0.19, country: 'DE' },
      },
    });
  });

  it('keeps the amount as the gross total for tax-inclusive lines', () => {
    const [action] = buildLineItemTaxActions(
      calculation([line({ tax_behavior: 'inclusive', amount: 11900 })]),
      'DE'
    );
    expect(action.externalTaxAmount.totalGross.centAmount).toEqual(11900);
  });

  it('creates one action per line item', () => {
    const actions = buildLineItemTaxActions(
      calculation([
        line(),
        line({ reference: 'li-2', amount: 500, amount_tax: 95 }),
      ]),
      'DE'
    );
    expect(actions.map((a) => a.lineItemId)).toEqual(['li-1', 'li-2']);
    expect(actions[1].externalTaxAmount.totalGross.centAmount).toEqual(595);
  });

  it('uses the tax breakdown of each line, not the first one of the calculation', () => {
    const [first, second] = buildLineItemTaxActions(
      calculation(
        [
          line(),
          line({
            reference: 'li-2',
            tax_breakdown: [
              {
                tax_rate_details: {
                  tax_type: 'vat',
                  percentage_decimal: '7.0',
                  country: 'DE',
                },
              },
            ],
          }),
        ],
        {
          tax_breakdown: [
            {
              tax_rate_details: {
                percentage_decimal: '99',
                tax_type: 'x',
                country: 'XX',
              },
            },
          ],
        }
      ),
      'DE'
    );
    expect(first.externalTaxAmount.taxRate.amount).toEqual(0.19);
    expect(second.externalTaxAmount.taxRate.amount).toEqual(0.07);
  });

  it('falls back to the calculation breakdown when a line has none', () => {
    const [action] = buildLineItemTaxActions(
      calculation([line({ tax_breakdown: undefined })], {
        tax_breakdown: [
          {
            tax_rate_details: {
              tax_type: 'vat',
              percentage_decimal: '20',
              country: 'FR',
            },
          },
        ],
      }),
      'DE'
    );
    expect(action.externalTaxAmount.taxRate).toEqual({
      name: 'vat',
      amount: 0.2,
      country: 'FR',
    });
  });

  it('handles a line with no tax: zero rate, a name and the address country', () => {
    const [action] = buildLineItemTaxActions(
      calculation([line({ amount_tax: 0, tax_breakdown: [] })]),
      'DE'
    );
    expect(action.externalTaxAmount.totalGross.centAmount).toEqual(10000);
    expect(action.externalTaxAmount.taxRate).toEqual({
      name: 'Tax',
      amount: 0,
      country: 'DE',
    });
  });

  it.each([
    ['no calculation', undefined],
    ['no line items', calculation(undefined)],
    ['empty line items', calculation([])],
    ['no currency', calculation([line()], { currency: undefined })],
    ['a line without reference', calculation([line({ reference: undefined })])],
  ])('throws a clear error on %s instead of crashing', (_name, value) => {
    expect(() => buildLineItemTaxActions(value, 'DE')).toThrow(
      /Stripe returned/
    );
  });
});

describe('buildTaxRate', () => {
  it('adds the percentages of several jurisdictions and joins their names', () => {
    expect(
      buildTaxRate(
        [
          {
            tax_rate_details: {
              tax_type: 'sales_tax',
              percentage_decimal: '6.5',
              country: 'US',
              state: 'WA',
            },
          },
          {
            tax_rate_details: {
              tax_type: 'sales_tax',
              percentage_decimal: '3.1',
              country: 'US',
              state: 'WA',
            },
          },
          {
            tax_rate_details: {
              tax_type: 'local',
              percentage_decimal: '1.0',
              country: 'US',
            },
          },
        ],
        'US'
      )
    ).toEqual({
      name: 'sales_tax + local',
      amount: 0.106,
      country: 'US',
      state: 'WA',
    });
  });

  it('ignores a rate that is not a number', () => {
    expect(
      buildTaxRate(
        [{ tax_rate_details: { percentage_decimal: 'abc', country: 'DE' } }],
        'DE'
      ).amount
    ).toEqual(0);
  });
});
