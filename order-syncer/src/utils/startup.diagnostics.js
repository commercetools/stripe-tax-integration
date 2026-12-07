import { logger } from './logger.util.js';
import readConfiguration from './config.util.js';
import { diagnose } from './diagnosis.util.js';

export function describeStripeKey(key) {
  if (!key) return { kind: 'missing' };
  const match = /^(rk|sk)_(test|live)_/.exec(key);
  if (!match) return { kind: 'unrecognized' };
  return { kind: match[1] === 'rk' ? 'restricted' : 'secret', mode: match[2] };
}

/** Log the effective, non secret configuration once, and every problem with it. */
export function logStartupDiagnostics() {
  const stripeKey = describeStripeKey(process.env.STRIPE_RESTRICTED_API_KEY);
  try {
    const config = readConfiguration();
    logger.info('[startup] order-syncer configuration', {
      event: 'startup',
      projectKey: config.projectKey,
      apiUrl: config.apiUrl,
      authUrl: config.authUrl,
      scope: config.scope,
      customTypeKey: config.customTypeKey,
      stripeKeyKind: stripeKey.kind,
      stripeKeyMode: stripeKey.mode,
    });
  } catch (err) {
    const d = diagnose(err);
    logger.error(`[startup] ${d.message}`, {
      event: 'startup',
      reason: d.reason,
      hint: d.hint,
      ...d.details,
    });
  }
  if (stripeKey.kind === 'missing') {
    logger.error(
      '[startup] STRIPE_RESTRICTED_API_KEY is not set: no tax transaction can be recorded.',
      { event: 'startup', reason: 'STRIPE_KEY_MISSING' }
    );
  } else if (stripeKey.kind === 'unrecognized') {
    logger.error(
      '[startup] STRIPE_RESTRICTED_API_KEY does not look like a Stripe API key (expected rk_test_... or rk_live_...).',
      { event: 'startup', reason: 'STRIPE_AUTHENTICATION' }
    );
  } else if (stripeKey.kind === 'secret') {
    logger.warn(
      '[startup] STRIPE_RESTRICTED_API_KEY is a Stripe secret key (sk_...), prefer a restricted key (rk_...).',
      { event: 'startup' }
    );
  }
}
