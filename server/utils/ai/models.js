/**
 * Default and suggested models per provider. The model is free text in the UI, so new models
 * can be used without changing this file; these are only defaults and suggestions.
 */

const Providers = {
  ANTHROPIC: 'anthropic',
  OPENAI: 'openai',
};

const MODELS = {
  [Providers.ANTHROPIC]: {
    default: 'claude-haiku-5-5',
    suggested: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'],
  },
  [Providers.OPENAI]: {
    default: 'gpt-5.4-mini',
    suggested: ['gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-5.4'],
  },
};

const getDefaultModel = (provider) => (MODELS[provider] ? MODELS[provider].default : null);

module.exports = {
  Providers,
  MODELS,
  getDefaultModel,
};
