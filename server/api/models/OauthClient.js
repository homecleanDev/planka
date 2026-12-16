/**
 * OauthClient.js
 *
 * @description :: OAuth clients registered through Dynamic Client Registration (RFC 7591), e.g.
 *                 claude.ai or ChatGPT connectors.
 */

module.exports = {
  attributes: {
    clientId: {
      type: 'string',
      required: true,
      columnName: 'client_id',
    },
    clientSecretEncrypted: {
      type: 'string',
      allowNull: true,
      columnName: 'client_secret_encrypted',
    },
    clientName: {
      type: 'string',
      allowNull: true,
      columnName: 'client_name',
    },
    metadata: {
      type: 'json',
      required: true,
    },
  },

  tableName: 'oauth_client',

  customToJSON() {
    return _.omit(this, ['clientSecretEncrypted', 'metadata']);
  },
};
