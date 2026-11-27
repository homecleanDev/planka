const Errors = {
  USER_NOT_FOUND: {
    userNotFound: 'User not found',
  },
};

// Admin-only: clears a user's 2FA (e.g. lost authenticator). They'll be asked to set it up again.
module.exports = {
  inputs: {
    id: {
      type: 'string',
      regex: /^[0-9]+$/,
      required: true,
    },
  },

  exits: {
    userNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const updatedUser = await User.updateOne({
      id: inputs.id,
      deletedAt: null,
    }).set({
      twoFactorMethod: null,
      twoFactorSecret: null,
      twoFactorPendingSecret: null,
      twoFactorLastUsedStep: null,
      twoFactorCodeHash: null,
      twoFactorCodeExpiresAt: null,
      twoFactorCodeSentAt: null,
      twoFactorChallengeId: null,
      twoFactorFailedAttempts: 0,
    });

    if (!updatedUser) {
      throw Errors.USER_NOT_FOUND;
    }

    const user = await sails.helpers.users.getOne(updatedUser.id);

    await sails.helpers.twoFactor.broadcastUserUpdate.with({
      user,
      request: this.req,
    });

    return {
      item: user,
    };
  },
};
