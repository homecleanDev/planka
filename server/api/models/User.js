/**
 * User.js
 *
 * @description :: A model definition represents a database table/collection.
 * @docs        :: https://sailsjs.com/docs/concepts/models-and-orm/models
 */

const SYSTEM_USER_EMAIL = 'planka-ai@system.local';

const DEFAULT_REMINDER_SETTINGS = {
  dueSoon: true,
  overdue: true,
  dailyDigest: true,
};

module.exports = {
  SYSTEM_USER_EMAIL,

  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    email: {
      type: 'string',
      isEmail: true,
      required: true,
    },
    password: {
      type: 'string',
    },
    isAdmin: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'is_admin',
    },
    isSso: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'is_sso',
    },
    name: {
      type: 'string',
      required: true,
    },
    username: {
      type: 'string',
      isNotEmptyString: true,
      minLength: 3,
      maxLength: 16,
      regex: /^[a-zA-Z0-9]+((_|\.)?[a-zA-Z0-9])*$/,
      allowNull: true,
    },
    avatar: {
      type: 'json',
    },
    phone: {
      type: 'string',
      isNotEmptyString: true,
      allowNull: true,
    },
    organization: {
      type: 'string',
      isNotEmptyString: true,
      allowNull: true,
    },
    language: {
      type: 'string',
      isNotEmptyString: true,
      allowNull: true,
    },
    subscribeToOwnCards: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'subscribe_to_own_cards',
    },
    isSystem: {
      type: 'boolean',
      defaultsTo: false,
      columnName: 'is_system',
    },
    reminderSettings: {
      type: 'json',
      columnName: 'reminder_settings',
    },
    lastDigestSentAt: {
      type: 'ref',
      columnName: 'last_digest_sent_at',
    },
    deletedAt: {
      type: 'ref',
      columnName: 'deleted_at',
    },
    passwordChangedAt: {
      type: 'ref',
      columnName: 'password_changed_at',
    },
    twoFactorMethod: {
      type: 'string',
      isIn: ['email', 'totp'],
      allowNull: true,
      columnName: 'two_factor_method',
    },
    twoFactorSecret: {
      type: 'string',
      allowNull: true,
      columnName: 'two_factor_secret',
    },
    twoFactorPendingSecret: {
      type: 'string',
      allowNull: true,
      columnName: 'two_factor_pending_secret',
    },
    twoFactorLastUsedStep: {
      type: 'number',
      allowNull: true,
      columnName: 'two_factor_last_used_step',
    },
    twoFactorCodeHash: {
      type: 'string',
      allowNull: true,
      columnName: 'two_factor_code_hash',
    },
    twoFactorCodeExpiresAt: {
      type: 'ref',
      columnName: 'two_factor_code_expires_at',
    },
    twoFactorCodeSentAt: {
      type: 'ref',
      columnName: 'two_factor_code_sent_at',
    },
    twoFactorChallengeId: {
      type: 'string',
      allowNull: true,
      columnName: 'two_factor_challenge_id',
    },
    twoFactorFailedAttempts: {
      type: 'number',
      defaultsTo: 0,
      columnName: 'two_factor_failed_attempts',
    },

    //  ╔═╗╔╦╗╔╗ ╔═╗╔╦╗╔═╗
    //  ║╣ ║║║╠╩╗║╣  ║║╚═╗
    //  ╚═╝╩ ╩╚═╝╚═╝═╩╝╚═╝

    //  ╔═╗╔═╗╔═╗╔═╗╔═╗╦╔═╗╔╦╗╦╔═╗╔╗╔╔═╗
    //  ╠═╣╚═╗╚═╗║ ║║  ║╠═╣ ║ ║║ ║║║║╚═╗
    //  ╩ ╩╚═╝╚═╝╚═╝╚═╝╩╩ ╩ ╩ ╩╚═╝╝╚╝╚═╝

    managerProjects: {
      collection: 'Project',
      via: 'userId',
      through: 'ProjectManager',
    },
    membershipBoards: {
      collection: 'Board',
      via: 'userId',
      through: 'BoardMembership',
    },
    subscriptionCards: {
      collection: 'Card',
      via: 'userId',
      through: 'CardSubscription',
    },
    membershipCards: {
      collection: 'Card',
      via: 'userId',
      through: 'CardMembership',
    },
    identityProviders: {
      collection: 'IdentityProviderUser',
      via: 'userId',
    },
    groups: {
      collection: 'Group',
      via: 'userId',
      through: 'UserGroup',
    },
  },

  DEFAULT_REMINDER_SETTINGS,

  tableName: 'user_account',

  customToJSON() {
    // System users (e.g. "Planka AI") are locked the same way as the default admin
    const isDefaultAdmin = this.email === sails.config.custom.defaultAdminEmail || !!this.isSystem;
    const groups = (this.groups || []).map((group) => _.pick(group, ['id', 'name']));
    const groupIds = groups.map((group) => group.id);

    return {
      ..._.omit(this, [
        'password',
        'isSso',
        'avatar',
        'passwordChangedAt',
        'groups',
        'twoFactorSecret',
        'twoFactorPendingSecret',
        'twoFactorLastUsedStep',
        'twoFactorCodeHash',
        'twoFactorCodeExpiresAt',
        'twoFactorCodeSentAt',
        'twoFactorChallengeId',
        'twoFactorFailedAttempts',
        'reminderSettings',
        'lastDigestSentAt',
      ]),
      isSystem: !!this.isSystem,
      reminderSettings: {
        ...DEFAULT_REMINDER_SETTINGS,
        ...(this.reminderSettings || {}),
      },
      twoFactorMethod: this.twoFactorMethod || null,
      isLocked: this.isSso || isDefaultAdmin,
      isRoleLocked: (this.isSso && !sails.config.custom.oidcIgnoreRoles) || isDefaultAdmin,
      isUsernameLocked: (this.isSso && !sails.config.custom.oidcIgnoreUsername) || isDefaultAdmin,
      isDeletionLocked: isDefaultAdmin,
      groups,
      groupIds,
      avatarUrl:
        this.avatar &&
        `${sails.config.custom.userAvatarsUrl}/${this.avatar.dirname}/square-100.${this.avatar.extension}`,
    };
  },
};
