const Errors = {
  EMAIL_NOT_CONFIGURED: {
    emailNotConfigured: 'Email is not configured',
  },
  TOO_MANY_REQUESTS: {
    tooManyRequests: 'Please wait before requesting a new code',
  },
};

module.exports = {
  exits: {
    emailNotConfigured: {
      responseType: 'unprocessableEntity',
    },
    tooManyRequests: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn() {
    const { currentUser } = this.req;

    await sails.helpers.twoFactor.sendEmailCode
      .with({
        user: currentUser,
        purpose: 'setup',
      })
      .intercept('emailNotConfigured', () => Errors.EMAIL_NOT_CONFIGURED)
      .intercept('tooManyRequests', () => Errors.TOO_MANY_REQUESTS);

    return {
      item: {
        email: currentUser.email,
      },
    };
  },
};
