/**
 * OauthAuthorizationCode.js
 *
 * @description :: Short-lived, single-use authorization codes (PKCE S256).
 */

module.exports = {
  attributes: {
    codeHash: {
      type: 'string',
      required: true,
      columnName: 'code_hash',
    },
    clientId: {
      type: 'string',
      required: true,
      columnName: 'client_id',
    },
    codeChallenge: {
      type: 'string',
      required: true,
      columnName: 'code_challenge',
    },
    redirectUri: {
      type: 'string',
      required: true,
      columnName: 'redirect_uri',
    },
    scopes: {
      type: 'json',
      required: true,
    },
    resource: {
      type: 'string',
      allowNull: true,
    },
    expiresAt: {
      type: 'ref',
      required: true,
      columnName: 'expires_at',
    },

    userId: {
      model: 'User',
      required: true,
      columnName: 'user_id',
    },
  },

  tableName: 'oauth_authorization_code',
};
