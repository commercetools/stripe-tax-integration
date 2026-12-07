import _ from 'lodash';
import stripe from 'stripe';
import {logger} from '../utils/logger.utils.js';
import {
    HTTP_STATUS_BAD_REQUEST,
    HTTP_STATUS_SERVER_ERROR,
    HTTP_STATUS_SUCCESS_ACCEPTED,
} from '../constants/http.status.constants.js';

import CustomError from '../errors/custom.error.js';
import configUtils from '../utils/config.util.js';
import { createApiRoot } from '../clients/create.client.js';
import { TAX_CALCULATION_REFERENCE_FIELD } from '../constants/custom.type.constants.js';


export const taxHandler = async (request, response) => {
    let calculation;

    logger.info(`request body: ${JSON.stringify(request.body)}`);
    const cartRequestBody = request.body?.resource?.obj;
    if (_.isEmpty(cartRequestBody)) {
        return response
            .status(HTTP_STATUS_BAD_REQUEST)
            .send(
                new CustomError(
                    HTTP_STATUS_BAD_REQUEST,
                    'Missing cart information in the request body.'
                )
            );
    }

    const taxRequest = mapCartRequestToTaxRequest(cartRequestBody);
    let actionItems;
    try {
        // Fail before calling Stripe if the tax mode cannot be set on this cart
        const taxModeActions = buildTaxModeActions(cartRequestBody);

        const stripeInstance = new stripe(configUtils.readConfiguration().stripeRestrictedApiKey);
        calculation = await stripeInstance.tax.calculations.create(taxRequest);

        actionItems = [
            ...taxModeActions,
            ...(await addUpdateCartLineItems(cartRequestBody, calculation)),
        ];
    } catch (err) {
        logger.error(err);
        if (Number.isInteger(err.statusCode)) return response.status(err.statusCode).send(err);
        return response.status(HTTP_STATUS_SERVER_ERROR).send(err);
    }

    return response.status(HTTP_STATUS_SUCCESS_ACCEPTED).send(
        { actions: actionItems }
    );
};

const EXTERNAL_AMOUNT_TAX_MODE = 'ExternalAmount';

/**
 * setLineItemTaxAmount only works on carts in the ExternalAmount tax mode, so a cart that matched
 * the Extension trigger in another mode is switched first. The returned actions must come first.
 * commercetools does not allow changeTaxMode on Frozen carts, so those are rejected up front with
 * an explicit message instead of failing later with a commercetools error.
 */
export function buildTaxModeActions(cart) {
    if (cart.taxMode === EXTERNAL_AMOUNT_TAX_MODE) return [];

    if (cart.cartState === 'Frozen') {
        throw new CustomError(
            HTTP_STATUS_BAD_REQUEST,
            `The cart is frozen and its tax mode is ${cart.taxMode}, but commercetools does not allow changing the tax mode of a frozen cart. ` +
                `Set the tax mode to ${EXTERNAL_AMOUNT_TAX_MODE} before the cart is frozen, or let the Extension trigger on active carts (CTP_EXTENSION_TRIGGER_CONDITION).`
        );
    }

    return [{ action: 'changeTaxMode', taxMode: EXTERNAL_AMOUNT_TAX_MODE }];
}

let customTypeId;

/**
 * Resolve (and cache) the id of the custom type configured by CTP_CUSTOM_TYPE_KEY.
 * The type is created or extended by the order-syncer post-deploy script.
 */
async function getCustomTypeId(typeKey) {
    if (!customTypeId) {
        const { body } = await createApiRoot().types().withKey({ key: typeKey }).get().execute();
        customTypeId = body.id;
    }
    return customTypeId;
}

/**
 * Store the Stripe calculation id on the cart without losing custom fields the cart already has.
 * setCustomType replaces the whole custom object, so it is only used for carts without a custom type.
 */
export async function buildCalculationReferenceAction(
    cart,
    calculationId,
    resolveTypeId = getCustomTypeId
) {
    const typeKey = configUtils.readConfiguration().customTypeKey;

    if (!cart.custom?.type) {
        return {
            action: "setCustomType",
            type: {
                key: typeKey,
                typeId: "type"
            },
            fields: {
                [TAX_CALCULATION_REFERENCE_FIELD]: calculationId
            }
        };
    }

    if (cart.custom.type.id !== await resolveTypeId(typeKey)) {
        throw new CustomError(
            HTTP_STATUS_BAD_REQUEST,
            `The cart already uses another custom type. Set CTP_CUSTOM_TYPE_KEY to the key of the type used on your carts (currently "${typeKey}").`
        );
    }

    return {
        action: "setCustomField",
        name: TAX_CALCULATION_REFERENCE_FIELD,
        value: calculationId
    };
}

async function addUpdateCartLineItems(cart, calculation) {
    let actionItems = [];

    actionItems.push(await buildCalculationReferenceAction(cart, calculation.id));

    const taxRateDetails = calculation.tax_breakdown[0]?.tax_rate_details;
    const calculatedLineItems = calculation.line_items?.data;
    for (const lineItemTaxData of calculatedLineItems) {
        actionItems.push({
            action: "setLineItemTaxAmount",
            lineItemId: lineItemTaxData.reference,
            externalTaxAmount: {
                totalGross: {
                    currencyCode: calculation.currency?.toUpperCase(),
                    centAmount: lineItemTaxData.amount_tax
                },
                taxRate: {
                    name: taxRateDetails?.tax_type,
                    amount: parseFloat(taxRateDetails?.percentage_decimal),
                    country: taxRateDetails?.country
                }
            }
        });
    }

    return actionItems;
}

function mapCartRequestToTaxRequest(cartRequest) {
    let taxRequest = {customer_details: {address: {}}, line_items: []};

    taxRequest.currency = cartRequest.totalPrice?.currencyCode;
    taxRequest.customer_details.address.country = cartRequest.country;

    let cartShippingAddress;
    if(cartRequest.shippingMode === 'Single'){
        cartShippingAddress = cartRequest.shippingAddress;
    } else {
        cartShippingAddress = cartRequest.shipping[0]?.shippingAddress;
    }
    taxRequest.customer_details.address.postal_code = cartShippingAddress.postal_code;
    taxRequest.customer_details.address.line1 = cartShippingAddress.streetName;
    taxRequest.customer_details.address_source = 'shipping';

    for (const cartLineItem of cartRequest.lineItems) {

        let lineItemData = {};
        lineItemData.amount = cartLineItem.totalPrice?.centAmount;
        lineItemData.reference = cartLineItem.id;

        taxRequest.line_items.push(lineItemData);
    }

    taxRequest.expand = ['line_items']

    return taxRequest;
}
