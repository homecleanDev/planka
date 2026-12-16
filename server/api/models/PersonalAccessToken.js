/**
 * PersonalAccessToken.js
 *
 * @description :: Long-lived API tokens created by users (for MCP clients such as Claude Desktop,
 *                 Claude Code or Cursor, and for scripts). Only a SHA-256 hash is stored. Tokens
 *                 never expire; they are deleted when revoked or when the user is deleted.
 */

const Scopes = {
  READ: 'read',
  WRITE: 'write',
};

const TOKEN_PREFIX = 'plk_';

module.exports = {
  Scopes,
  TOKEN_PREFIX,

  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    name: {
      type: 'string',
      required: true,
    },
    tokenHash: {
      type: 'string',
      required: true,
      columnName: 'token_hash',
    },
    tokenHint: {
      type: 'string',
      required: true,
      columnName: 'token_hint',
    },
    scopes: {
      type: 'json',
      required: true,
    },
    lastUsedAt: {
      type: 'ref',
      columnName: 'last_used_at',
    },

    //  ╔═╗╔═╗╔═╗╔═╗╔═╗╦╔═╗╔╦╗╦╔═╗╔╗╔╔═╗
    //  ╠═╣╚═╗╚═╗║ ║║  ║╠═╣ ║ ║║ ║║║║╚═╗
    //  ╩ ╩╚═╝╚═╝╚═╝╚═╝╩╩ ╩ ╩ ╩╚═╝╝╚╝╚═╝

    userId: {
      model: 'User',
      required: true,
      columnName: 'user_id',
    },
  },

  tableName: 'personal_access_token',

  customToJSON() {
    return _.omit(this, ['tokenHash']);
  },
};
