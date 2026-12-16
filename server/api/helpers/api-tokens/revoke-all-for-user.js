/**
 * Deletes every personal access token, OAuth grant and pending OAuth authorization code of a
 * user. Used when a user is deleted (and by admins via "Revoke all AI/API access").
 */
module.exports = {
  inputs: {
    userId: {
      type: 'string',
      required: true,
    },
    includePersonalAccessTokens: {
      type: 'boolean',
      defaultsTo: true,
    },
  },

  async fn(inputs) {
    const { userId } = inputs;

    const [personalAccessTokens, oauthGrants] = await Promise.all([
      inputs.includePersonalAccessTokens
        ? PersonalAccessToken.destroy({ userId }).fetch()
        : Promise.resolve([]),
      OauthGrant.destroy({ userId }).fetch(),
      OauthAuthorizationCode.destroy({ userId }),
    ]);

    return {
      personalAccessTokens: personalAccessTokens.length,
      oauthGrants: oauthGrants.length,
    };
  },
};
