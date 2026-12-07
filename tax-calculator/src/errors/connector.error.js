/**
 * A known failure of the connector itself (configuration, an unusable Stripe response...), as
 * opposed to a validation failure of the cart (ExtensionError). commercetools receives a plain 500;
 * the reason and the hint are for the logs.
 */
export default class ConnectorError extends Error {
  constructor(reason, message, { hint, details } = {}) {
    super(message);
    this.name = 'ConnectorError';
    this.reason = reason;
    if (hint) this.hint = hint;
    if (details) this.details = details;
  }
}
