import { expect, describe, it, afterEach } from '@jest/globals';
import { buildExtensionDraft } from '../../src/connectors/extension.draft.js';
import configUtil from '../../src/utils/config.util.js';

const BASE_ENV = {
  CTP_PROJECT_KEY: 'my-project',
  CTP_CLIENT_ID: 'a'.repeat(24),
  CTP_CLIENT_SECRET: 'b'.repeat(32),
  CTP_SCOPE: 'manage_extensions:my-project',
  CTP_API_URL: 'https://api.europe-west1.gcp.commercetools.com',
  CTP_AUTH_URL: 'https://auth.europe-west1.gcp.commercetools.com',
};

describe('API Extension trigger', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  const withEnv = (env) => {
    process.env = { ...original, ...BASE_ENV, ...env };
    delete process.env.CTP_EXTENSION_TRIGGER_ACTIONS;
    delete process.env.CTP_EXTENSION_TRIGGER_CONDITION;
    Object.assign(process.env, env);
  };

  it('defaults to the Update action on frozen ExternalAmount carts', () => {
    withEnv({});
    const config = configUtil.readConfiguration();
    expect(config.extensionTriggerActions).toEqual(['Update']);
    expect(config.extensionTriggerCondition).toEqual(
      'taxMode="ExternalAmount" and cartState="Frozen"'
    );
  });

  it('builds the draft with the configured trigger, keeping quotes in the condition intact', () => {
    withEnv({
      CTP_EXTENSION_TRIGGER_ACTIONS: 'Create, Update',
      CTP_EXTENSION_TRIGGER_CONDITION:
        'taxMode="ExternalAmount" and country="DE"',
    });
    const { extensionTriggerActions, extensionTriggerCondition } =
      configUtil.readConfiguration();
    const draft = buildExtensionDraft('my-ext', 'https://svc.example.com', {
      actions: extensionTriggerActions,
      condition: extensionTriggerCondition,
    });
    expect(draft.key).toEqual('my-ext');
    expect(draft.destination.url).toEqual('https://svc.example.com');
    expect(draft.triggers).toEqual([
      {
        resourceTypeId: 'cart',
        actions: ['Create', 'Update'],
        condition: 'taxMode="ExternalAmount" and country="DE"',
      },
    ]);
  });

  it('rejects unknown trigger actions', () => {
    withEnv({ CTP_EXTENSION_TRIGGER_ACTIONS: 'Update,Delete' });
    expect(() => configUtil.readConfiguration()).toThrow(
      /Invalid Environment Variables/
    );
  });
});
