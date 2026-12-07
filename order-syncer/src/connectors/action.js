import {
  MESSAGE_TYPE,
  TAX_CALCULATION_REFERENCE_FIELD,
  TAX_TRANSACTION_REFERENCE_FIELD,
} from '../constants/connectors.constants.js';

const TAX_FIELD_DEFINITIONS = [
  {
    name: TAX_CALCULATION_REFERENCE_FIELD,
    label: {
      en: 'Tax Calculation Reference',
    },
    required: false,
    type: {
      name: 'String',
    },
    inputHint: 'SingleLine',
  },
  {
    name: TAX_TRANSACTION_REFERENCE_FIELD,
    label: {
      en: 'Tax Transaction Reference',
    },
    required: false,
    type: {
      name: 'String',
    },
    inputHint: 'SingleLine',
  },
];

/**
 * Make sure the custom type identified by `typeKey` can hold the Stripe references.
 * - If the type does not exist it is created.
 * - If it already exists (e.g. the merchant's own cart type) it is extended with
 *   the missing field definitions, existing fields are never modified or removed.
 * The 'order' resource type id applies to both Carts and Orders.
 */
export async function ensureCustomType(apiRoot, typeKey) {
  const {
    body: { results: types },
  } = await apiRoot
    .types()
    .get({
      queryArgs: {
        where: `key = "${typeKey}"`,
      },
    })
    .execute();

  const existingType = types?.[0];
  if (!existingType) {
    await apiRoot
      .types()
      .post({
        body: {
          key: typeKey,
          name: {
            en: 'Tax transaction',
          },
          description: {
            en: 'Additional field to store tax result from Stripe',
          },
          resourceTypeIds: ['order'],
          fieldDefinitions: TAX_FIELD_DEFINITIONS,
        },
      })
      .execute();
    return;
  }

  if (!existingType.resourceTypeIds.includes('order')) {
    throw new Error(
      `The existing type "${typeKey}" does not apply to carts and orders ` +
        "(resourceTypeIds must include 'order', which cannot be changed on an existing type). " +
        'Set CTP_CUSTOM_TYPE_KEY to a type that does.'
    );
  }

  const actions = [];
  for (const definition of TAX_FIELD_DEFINITIONS) {
    const current = existingType.fieldDefinitions.find(
      (field) => field.name === definition.name
    );
    if (!current) {
      actions.push({
        action: 'addFieldDefinition',
        fieldDefinition: definition,
      });
    } else if (current.type.name !== definition.type.name) {
      throw new Error(
        `The existing type "${typeKey}" already defines field "${definition.name}" ` +
          `as ${current.type.name}, but ${definition.type.name} is required.`
      );
    }
  }

  if (actions.length > 0) {
    await apiRoot
      .types()
      .withKey({ key: typeKey })
      .post({ body: { version: existingType.version, actions } })
      .execute();
  }
}

export async function deleteChangedOrderSubscription(
  apiRoot,
  ctpOrderChangeSubscriptionKey
) {
  const {
    body: { results: subscriptions },
  } = await apiRoot
    .subscriptions()
    .get({
      queryArgs: {
        where: `key = "${ctpOrderChangeSubscriptionKey}"`,
      },
    })
    .execute();

  if (subscriptions.length > 0) {
    const subscription = subscriptions[0];

    await apiRoot
      .subscriptions()
      .withKey({ key: ctpOrderChangeSubscriptionKey })
      .delete({
        queryArgs: {
          version: subscription.version,
        },
      })
      .execute();
  }
}

export async function createChangedOrderSubscription(
  apiRoot,
  topicName,
  projectId,
  ctpOrderChangeSubscriptionKey
) {
  await deleteChangedOrderSubscription(apiRoot, ctpOrderChangeSubscriptionKey);

  await apiRoot
    .subscriptions()
    .post({
      body: {
        key: ctpOrderChangeSubscriptionKey,
        destination: {
          type: 'GoogleCloudPubSub',
          topic: topicName,
          projectId,
        },
        messages: [
          {
            resourceTypeId: 'order',
            types: MESSAGE_TYPE,
          },
        ],
      },
    })
    .execute();
}
