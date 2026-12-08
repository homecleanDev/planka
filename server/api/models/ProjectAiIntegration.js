/**
 * ProjectAiIntegration.js
 *
 * @description :: Per-project AI provider settings. The API key is stored encrypted and is never
 *                 returned to clients.
 */

const Providers = {
  ANTHROPIC: 'anthropic',
  OPENAI: 'openai',
};

const DEFAULT_TRIAGE_OPTIONS = {
  setDueDate: true,
  applyLabels: true,
  moveToList: false,
  postComment: true,
  instructions: '',
};

module.exports = {
  Providers,
  DEFAULT_TRIAGE_OPTIONS,

  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    provider: {
      type: 'string',
      isIn: Object.values(Providers),
      required: true,
    },
    model: {
      type: 'string',
      allowNull: true,
    },
    apiKeyEncrypted: {
      type: 'string',
      allowNull: true,
      columnName: 'api_key_encrypted',
    },
    apiKeyLast4: {
      type: 'string',
      allowNull: true,
      columnName: 'api_key_last_4',
    },
    timezone: {
      type: 'string',
      defaultsTo: 'UTC',
    },
    isSmartTriageEnabled: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'is_smart_triage_enabled',
    },
    triageOptions: {
      type: 'json',
      columnName: 'triage_options',
    },
    lastError: {
      type: 'string',
      allowNull: true,
      columnName: 'last_error',
    },
    lastErrorAt: {
      type: 'ref',
      columnName: 'last_error_at',
    },

    //  ╔═╗╔═╗╔═╗╔═╗╔═╗╦╔═╗╔╦╗╦╔═╗╔╗╔╔═╗
    //  ╠═╣╚═╗╚═╗║ ║║  ║╠═╣ ║ ║║ ║║║║╚═╗
    //  ╩ ╩╚═╝╚═╝╚═╝╚═╝╩╩ ╩ ╩ ╩╚═╝╝╚╝╚═╝

    projectId: {
      model: 'Project',
      required: true,
      columnName: 'project_id',
    },
    createdByUserId: {
      model: 'User',
      columnName: 'created_by_user_id',
    },
  },

  tableName: 'project_ai_integration',

  customToJSON() {
    return {
      ..._.omit(this, ['apiKeyEncrypted']),
      hasApiKey: !!this.apiKeyEncrypted,
      triageOptions: {
        ...DEFAULT_TRIAGE_OPTIONS,
        ...(this.triageOptions || {}),
      },
    };
  },
};
