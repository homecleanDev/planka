const { decrypt } = require('../../../utils/crypto');
const { Providers, getProvider, getDefaultModel } = require('../../../utils/ai');

const Errors = {
  PROJECT_NOT_FOUND: {
    projectNotFound: 'Project not found',
  },
  API_KEY_REQUIRED: {
    apiKeyRequired: 'API key is required',
  },
};

/**
 * Checks that the provider accepts the key and model. Uses the key from the request when given
 * (so it can be tested before saving), otherwise the stored key.
 */
module.exports = {
  inputs: {
    projectId: {
      type: 'string',
      regex: /^[0-9]+$/,
      required: true,
    },
    provider: {
      type: 'string',
      isIn: Object.values(Providers),
    },
    model: {
      type: 'string',
      maxLength: 128,
      allowNull: true,
    },
    apiKey: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 512,
    },
  },

  exits: {
    projectNotFound: {
      responseType: 'notFound',
    },
    apiKeyRequired: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const project = await sails.helpers.ai
      .getManageableProject(inputs.projectId, currentUser)
      .intercept('projectNotFound', () => Errors.PROJECT_NOT_FOUND);

    const existing = await ProjectAiIntegration.findOne({
      projectId: project.id,
    });

    const providerName = inputs.provider || (existing && existing.provider);
    const isSameProvider = existing && existing.provider === providerName;

    let apiKey = inputs.apiKey && inputs.apiKey.trim();
    if (!apiKey && isSameProvider && existing.apiKeyEncrypted) {
      apiKey = decrypt(existing.apiKeyEncrypted);
    }

    if (!providerName || !apiKey) {
      throw Errors.API_KEY_REQUIRED;
    }

    const model =
      inputs.model || (isSameProvider && existing.model) || getDefaultModel(providerName);

    try {
      await getProvider(providerName).testConnection({
        apiKey,
        model,
      });
    } catch (error) {
      return {
        item: {
          ok: false,
          model,
          error: error.message,
        },
      };
    }

    return {
      item: {
        ok: true,
        model,
      },
    };
  },
};
