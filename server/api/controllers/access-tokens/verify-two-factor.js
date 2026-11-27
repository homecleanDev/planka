const {
  MAX_FAILED_ATTEMPTS,
  Methods,
  verifyEmailCode,
  verifyTotp,
} = require('../../../utils/twoFactor');
const { getRemoteAddress } = require('../../../utils/remoteAddress');

const Errors = {
  INVALID_TWO_FACTOR_TOKEN: {
    invalidTwoFactorToken: 'Invalid two-factor token',
  },
  INVALID_TWO_FACTOR_CODE: {
    invalidTwoFactorCode: 'Invalid two-factor code',
  },
};

module.exports = {
  inputs: {
    token: {
      type: 'string',
      required: true,
    },
    code: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 16,
      required: true,
    },
  },

  exits: {
    invalidTwoFactorToken: {
      responseType: 'unauthorized',
    },
    invalidTwoFactorCode: {
      responseType: 'unauthorized',
    },
  },

  async fn(inputs) {
    const remoteAddress = getRemoteAddress(this.req);

    const user = await sails.helpers.twoFactor
      .verifyChallengeToken(inputs.token)
      .intercept('invalidToken', () => Errors.INVALID_TWO_FACTOR_TOKEN);

    let isValid = false;
    const values = {};

    if (user.twoFactorMethod === Methods.TOTP) {
      const step = verifyTotp(user.twoFactorSecret, inputs.code, user.twoFactorLastUsedStep);

      if (step !== null) {
        isValid = true;
        values.twoFactorLastUsedStep = step;
      }
    } else if (user.twoFactorMethod === Methods.EMAIL) {
      isValid = verifyEmailCode(
        inputs.code,
        'login',
        user.twoFactorCodeHash,
        user.twoFactorCodeExpiresAt,
        sails.config.session.secret,
      );

      if (isValid) {
        Object.assign(values, {
          twoFactorCodeHash: null,
          twoFactorCodeExpiresAt: null,
        });
      }
    }

    if (!isValid) {
      const failedAttempts = user.twoFactorFailedAttempts + 1;
      sails.log.warn(`Invalid two-factor code! (IP: ${remoteAddress})`);

      if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
        // Burn the challenge: the user has to log in with their password again
        await User.updateOne({ id: user.id }).set({
          twoFactorChallengeId: null,
          twoFactorFailedAttempts: 0,
          twoFactorCodeHash: null,
          twoFactorCodeExpiresAt: null,
        });

        throw Errors.INVALID_TWO_FACTOR_TOKEN;
      }

      await User.updateOne({ id: user.id }).set({
        twoFactorFailedAttempts: failedAttempts,
      });

      throw Errors.INVALID_TWO_FACTOR_CODE;
    }

    await User.updateOne({ id: user.id }).set({
      ...values,
      twoFactorChallengeId: null,
      twoFactorFailedAttempts: 0,
    });

    const accessToken = sails.helpers.utils.createToken(user.id);

    await Session.create({
      accessToken,
      remoteAddress,
      userId: user.id,
      userAgent: this.req.headers['user-agent'],
    });

    return {
      item: accessToken,
    };
  },
};
