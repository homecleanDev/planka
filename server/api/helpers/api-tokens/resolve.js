const { getTokenType, hashToken } = require('../../../utils/api-tokens');

const LAST_USED_THROTTLE_MS = 60 * 1000;

/**
 * Resolves a personal access token (`plk_…`) or an OAuth access token (`plka_…`) to its user.
 *
 * Every call re-checks the database, so a revoked token or a deleted user stops working on the
 * very next request.
 *
 * Returns `{ user, scopes, type, tokenId, clientId }` or null.
 */
module.exports = {
  inputs: {
    token: {
      type: 'string',
      required: true,
    },
  },

  async fn(inputs) {
    const type = getTokenType(inputs.token);

    if (!type) {
      return null;
    }

    const tokenHash = hashToken(inputs.token);
    const now = new Date();

    let record;
    let Model;

    if (type === 'personal') {
      Model = PersonalAccessToken;
      record = await PersonalAccessToken.findOne({
        tokenHash,
      });
    } else {
      Model = OauthGrant;
      record = await OauthGrant.findOne({
        accessTokenHash: tokenHash,
      });

      if (record && new Date(record.accessTokenExpiresAt) <= now) {
        return null;
      }
    }

    if (!record) {
      return null;
    }

    const user = await sails.helpers.users.getOne(record.userId);

    if (!user || user.isSystem) {
      return null;
    }

    if (!record.lastUsedAt || now - new Date(record.lastUsedAt) > LAST_USED_THROTTLE_MS) {
      Model.updateOne({
        id: record.id,
      })
        .set({
          lastUsedAt: now.toISOString(),
        })
        .catch(() => {}); // best effort
    }

    return {
      user,
      type,
      scopes: record.scopes || [],
      tokenId: record.id,
      clientId: record.clientId || null,
    };
  },
};
