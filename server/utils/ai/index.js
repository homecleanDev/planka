const anthropic = require('./providers/anthropic');
const openai = require('./providers/openai');
const { Providers, MODELS, getDefaultModel } = require('./models');
const { AiProviderError, normalizeError } = require('./errors');

/**
 * Provider registry. To add a provider, implement `generateStructured` and `testConnection` in
 * `providers/<name>.js`, register it here and add it to `models.js`.
 */
const PROVIDERS = {
  [Providers.ANTHROPIC]: anthropic,
  [Providers.OPENAI]: openai,
};

const getProvider = (name) => {
  const provider = PROVIDERS[name];

  if (!provider) {
    throw new AiProviderError(`Unsupported AI provider: ${name}`);
  }

  return provider;
};

module.exports = {
  Providers,
  MODELS,
  PROVIDERS,
  getProvider,
  getDefaultModel,
  AiProviderError,
  normalizeError,
};
