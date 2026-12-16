/**
 * OauthGrant.js
 *
 * @description :: An access/refresh token pair issued to an OAuth client for a user. Refresh
 *                 tokens rotate on every use. Deleting the row revokes access immediately.
 */

module.exports = {
  attributes: {
    clientId: {
      type: 'string',
      required: true,
      columnName: 'client_id',
    },
    scopes: {
      type: 'json',
      required: true,
    },
    resource: {
      type: 'string',
      allowNull: true,
    },
    accessTokenHash: {
      type: 'string',
      required: true,
      columnName: 'access_token_hash',
    },
    accessTokenExpiresAt: {
      type: 'ref',
      required: true,
      columnName: 'access_token_expires_at',
    },
    refreshTokenHash: {
      type: 'string',
      required: true,
      columnName: 'refresh_token_hash',
    },
    refreshTokenExpiresAt: {
      type: 'ref',
      required: true,
      columnName: 'refresh_token_expires_at',
    },
    lastUsedAt: {
      type: 'ref',
      columnName: 'last_used_at',
    },

    userId: {
      model: 'User',
      required: true,
      columnName: 'user_id',
    },
  },

  tableName: 'oauth_grant',
};
