import { logger } from './logger.utils.js';
import configUtils from './config.util.js';
import { diagnose } from '../extension/diagnosis.js';

/**
 * What kind of Stripe key is configured, from its prefix only (the key itself is never logged).
 */
export function describeStripeKey(key) {
  if (!key) return { kind: 'missing' };
  const match = /^(rk|sk)_(test|live)_/.exec(key);
  if (!match) return { kind: 'unrecognized' };
  return { kind: match[1] === 'rk' ? 'restricted' : 'secret', mode: match[2] };
}

/**
 * Log the effective, non secret configuration once at startup, and every problem with it, so that
 * "tax is not applied because the connector is not configured" is visible before the first cart.
 * The application keeps running: every cart then reports the same problem with its reason.
 */
export function logStartupDiagnostics() {
  const stripeKey = describeStripeKey(process.env.STRIPE_RESTRICTED_API_KEY);

  try {
    const config = configUtils.readConfiguration();
    logger.info('[startup] tax-calculator configuration', {
      event: 'startup',
      projectKey: config.projectKey,
      apiUrl: config.apiUrl,
      authUrl: config.authUrl,
      scope: config.scope,
      customTypeKey: config.customTypeKey,
      extensionTriggerActions: config.extensionTriggerActions,
      extensionTriggerCondition: config.extensionTriggerCondition,
      stripeKeyKind: stripeKey.kind,
      stripeKeyMode: stripeKey.mode,
    });
  } catch (err) {
    const diagnosis = diagnose(err);
    logger.error(`[startup] ${diagnosis.message}`, {
      event: 'startup',
      reason: diagnosis.reason,
      hint: diagnosis.hint,
      ...diagnosis.details,
    });
  }

  if (stripeKey.kind === 'missing') {
    logger.error(
      '[startup] STRIPE_RESTRICTED_API_KEY is not set: no tax can be calculated.',
      {
        event: 'startup',
        reason: 'STRIPE_KEY_MISSING',
        hint: 'Set the global secured configuration STRIPE_RESTRICTED_API_KEY (a Stripe restricted key with the tax_calculations_and_transactions_write permission).',
      }
    );
  } else if (stripeKey.kind === 'unrecognized') {
    logger.error(
      '[startup] STRIPE_RESTRICTED_API_KEY does not look like a Stripe API key (expected rk_test_..., rk_live_...).',
      {
        event: 'startup',
        reason: 'STRIPE_AUTHENTICATION',
      }
    );
  } else if (stripeKey.kind === 'secret') {
    logger.warn(
      '[startup] STRIPE_RESTRICTED_API_KEY is a Stripe secret key (sk_...), not a restricted key.',
      {
        event: 'startup',
        hint: 'Prefer a restricted key (rk_...) with only the tax_calculations_and_transactions_write permission.',
      }
    );
  }
}
