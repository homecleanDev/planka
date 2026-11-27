const { Methods } = require('../../../utils/twoFactor');

const Errors = {
  INVALID_TWO_FACTOR_TOKEN: {
    invalidTwoFactorToken: 'Invalid two-factor token',
  },
  EMAIL_NOT_CONFIGURED: {
    emailNotConfigured: 'Email is not configured',
  },
  TOO_MANY_REQUESTS: {
    tooManyRequests: 'Please wait before requesting a new code',
  },
};

module.exports = {
  inputs: {
    token: {
      type: 'string',
      required: true,
    },
  },

  exits: {
    invalidTwoFactorToken: {
      responseType: 'unauthorized',
    },
    emailNotConfigured: {
      responseType: 'unprocessableEntity',
    },
    tooManyRequests: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const user = await sails.helpers.twoFactor
      .verifyChallengeToken(inputs.token)
      .intercept('invalidToken', () => Errors.INVALID_TWO_FACTOR_TOKEN);

    if (user.twoFactorMethod !== Methods.EMAIL) {
      throw Errors.INVALID_TWO_FACTOR_TOKEN;
    }

    await sails.helpers.twoFactor.sendEmailCode
      .with({
        user,
        purpose: 'login',
      })
      .intercept('emailNotConfigured', () => Errors.EMAIL_NOT_CONFIGURED)
      .intercept('tooManyRequests', () => Errors.TOO_MANY_REQUESTS);

    return {
      item: null,
    };
  },
};
