const { Providers } = require('../../../utils/ai/models');
const { encrypt } = require('../../../utils/crypto');
const { isValidTimezone } = require('../../../utils/timezone');

const Errors = {
  PROJECT_NOT_FOUND: {
    projectNotFound: 'Project not found',
  },
  API_KEY_REQUIRED: {
    apiKeyRequired: 'API key is required',
  },
};

const MAX_INSTRUCTIONS_LENGTH = 4000;

const triageOptionsValidator = (value) => {
  if (!_.isPlainObject(value)) {
    return false;
  }

  const booleanKeys = ['setDueDate', 'applyLabels', 'moveToList', 'postComment'];
  const allowedKeys = [...booleanKeys, 'instructions'];

  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    return false;
  }

  if (booleanKeys.some((key) => !_.isUndefined(value[key]) && !_.isBoolean(value[key]))) {
    return false;
  }

  if (
    !_.isUndefined(value.instructions) &&
    (!_.isString(value.instructions) || value.instructions.length > MAX_INSTRUCTIONS_LENGTH)
  ) {
    return false;
  }

  return true;
};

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
    // Write-only. Omit to keep the stored key.
    apiKey: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 512,
    },
    timezone: {
      type: 'string',
      custom: isValidTimezone,
    },
    isSmartTriageEnabled: {
      type: 'boolean',
    },
    triageOptions: {
      type: 'json',
      custom: triageOptionsValidator,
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

    const values = _.pick(inputs, ['provider', 'timezone', 'isSmartTriageEnabled']);

    if (!_.isUndefined(inputs.model)) {
      values.model = inputs.model ? inputs.model.trim() || null : null;
    }

    if (inputs.triageOptions) {
      values.triageOptions = {
        ...ProjectAiIntegration.DEFAULT_TRIAGE_OPTIONS,
        ...((existing && existing.triageOptions) || {}),
        ...inputs.triageOptions,
      };
    }

    if (inputs.apiKey) {
      const apiKey = inputs.apiKey.trim();

      values.apiKeyEncrypted = encrypt(apiKey);
      values.apiKeyLast4 = apiKey.slice(-4);
      values.lastError = null;
      values.lastErrorAt = null;
    }

    // Switching provider invalidates the stored key and model
    if (existing && values.provider && values.provider !== existing.provider) {
      if (!inputs.apiKey) {
        throw Errors.API_KEY_REQUIRED;
      }

      if (_.isUndefined(inputs.model)) {
        values.model = null;
      }
    }

    let integration;
    if (existing) {
      integration = await ProjectAiIntegration.updateOne({
        id: existing.id,
      }).set(values);
    } else {
      if (!inputs.provider || !inputs.apiKey) {
        throw Errors.API_KEY_REQUIRED;
      }

      integration = await ProjectAiIntegration.create({
        timezone: 'UTC',
        triageOptions: ProjectAiIntegration.DEFAULT_TRIAGE_OPTIONS,
        ...values,
        projectId: project.id,
        createdByUserId: currentUser.id,
      }).fetch();
    }

    await sails.helpers.ai.broadcastIntegration.with({
      projectId: project.id,
      item: integration,
      request: this.req,
    });

    return {
      item: integration,
    };
  },
};
