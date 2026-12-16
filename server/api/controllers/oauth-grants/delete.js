/**
 * Disconnects an OAuth app from the current user's account (revokes all its tokens).
 */
module.exports = {
  inputs: {
    clientId: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 255,
      required: true,
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const grants = await OauthGrant.destroy({
      userId: currentUser.id,
      clientId: inputs.clientId,
    }).fetch();

    await OauthAuthorizationCode.destroy({
      userId: currentUser.id,
      clientId: inputs.clientId,
    });

    return {
      item: {
        clientId: inputs.clientId,
        revoked: grants.length,
      },
    };
  },
};
