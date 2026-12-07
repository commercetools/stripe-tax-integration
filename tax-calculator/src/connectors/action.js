import _ from 'lodash';
import { serializeError } from 'serialize-error';
import { logger } from '../utils/logger.utils.js';
import { buildExtensionDraft } from './extension.draft.js';

export async function createCTPExtension(
  apiRoot,
  ctpTaxCalculatorExtensionKey,
  ctpExtensionBaseUrl,
  trigger
) {
  try {
    const extensionDraft = buildExtensionDraft(
      ctpTaxCalculatorExtensionKey,
      ctpExtensionBaseUrl,
      trigger
    );

    const triggerInfo = {
      event: 'extension_sync',
      extensionKey: ctpTaxCalculatorExtensionKey,
      destinationUrl: ctpExtensionBaseUrl,
      triggerActions: trigger?.actions,
      triggerCondition: trigger?.condition,
    };

    const response = await fetchExtensionByKey(
      apiRoot,
      ctpTaxCalculatorExtensionKey
    );
    const existingExtension = response?.results;
    if (existingExtension?.length) {
      const updateActions = buildUpdateActions(
        existingExtension[0],
        extensionDraft
      );
      if (updateActions.length > 0) {
        await apiRoot
          .extensions()
          .withId({ ID: existingExtension[0].id })
          .post({
            body: {
              actions: updateActions,
              version: existingExtension[0].version,
            },
          })
          .execute();
        logger.info(
          `[extension] Updated the cart API Extension ${ctpTaxCalculatorExtensionKey}. Only carts matching its trigger are sent to the tax-calculator.`,
          {
            ...triggerInfo,
            changes: updateActions.map((action) => action.action),
          }
        );
      } else {
        logger.info(
          `[extension] The cart API Extension ${ctpTaxCalculatorExtensionKey} is already up to date.`,
          triggerInfo
        );
      }
    } else {
      await apiRoot.extensions().post({ body: extensionDraft }).execute();
      logger.info(
        `[extension] Created the cart API Extension ${ctpTaxCalculatorExtensionKey}. Only carts matching its trigger are sent to the tax-calculator.`,
        triggerInfo
      );
    }
  } catch (err) {
    throw Error(
      `Failed to sync API extension (key=${ctpTaxCalculatorExtensionKey}). ` +
        `Error: ${JSON.stringify(serializeError(err))}`,
      { cause: err }
    );
  }
}

function buildUpdateActions(existingExtension, extensionDraft) {
  const actions = [];
  if (!_.isEqual(existingExtension.destination, extensionDraft.destination))
    actions.push({
      action: 'changeDestination',
      destination: extensionDraft.destination,
    });

  if (!_.isEqual(existingExtension.triggers, extensionDraft.triggers))
    actions.push({
      action: 'changeTriggers',
      triggers: extensionDraft.triggers,
    });

  return actions;
}

async function fetchExtensionByKey(apiRoot, key) {
  try {
    const { body } = await apiRoot
      .extensions()
      .get({
        queryArgs: {
          where: `key = "${key}"`,
        },
      })
      .execute();
    return body;
  } catch (err) {
    if (err.statusCode === 404) return null;
    throw err;
  }
}

export async function deleteCTPExtension(
  apiRoot,
  ctpTaxCalculatorExtensionKey
) {
  const existingExtension = await fetchExtensionByKey(
    apiRoot,
    ctpTaxCalculatorExtensionKey
  );
  if (existingExtension !== null) {
    await apiRoot
      .extension()
      .withKey({ key: ctpTaxCalculatorExtensionKey })
      .delete({
        queryArgs: {
          version: existingExtension.version,
        },
      })
      .execute();
  } else {
    logger.info(
      'No API extension found for the given key ' +
        `(key=${ctpTaxCalculatorExtensionKey})`
    );
  }
}
