const bcrypt = require('bcrypt');

const {
  MAX_FAILED_ATTEMPTS,
  Methods,
  verifyEmailCode,
  verifyTotp,
} = require('../../../utils/twoFactor');

const Errors = {
  INVALID_TWO_FACTOR_CODE: {
    invalidTwoFactorCode: 'Invalid two-factor code',
  },
  INVALID_CURRENT_PASSWORD: {
    invalidCurrentPassword: 'Invalid current password',
  },
  SETUP_NOT_STARTED: {
    setupNotStarted: 'Two-factor setup not started',
  },
};

module.exports = {
  inputs: {
    method: {
      type: 'string',
      isIn: Object.values(Methods),
      required: true,
    },
    code: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 16,
      required: true,
    },
    currentPassword: {
      type: 'string',
      isNotEmptyString: true,
    },
  },

  exits: {
    invalidTwoFactorCode: {
      responseType: 'forbidden',
    },
    invalidCurrentPassword: {
      responseType: 'forbidden',
    },
    setupNotStarted: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    // Changing an already configured 2FA requires re-authentication, like email/password changes.
    // Locked users (SSO, default admin) can't manage their password here, so they're exempt.
    const isLocked =
      currentUser.isSso || currentUser.email === sails.config.custom.defaultAdminEmail;

    if (currentUser.twoFactorMethod && !isLocked) {
      if (
        !inputs.currentPassword ||
        !bcrypt.compareSync(inputs.currentPassword, currentUser.password)
      ) {
        throw Errors.INVALID_CURRENT_PASSWORD;
      }
    }

    if (currentUser.twoFactorFailedAttempts >= MAX_FAILED_ATTEMPTS) {
      // Too many wrong codes for this setup attempt: force a fresh secret/code
      await User.updateOne({ id: currentUser.id }).set({
        twoFactorPendingSecret: null,
        twoFactorCodeHash: null,
        twoFactorCodeExpiresAt: null,
        twoFactorFailedAttempts: 0,
      });

      throw Errors.SETUP_NOT_STARTED;
    }

    const values = {
      twoFactorMethod: inputs.method,
      twoFactorPendingSecret: null,
      twoFactorCodeHash: null,
      twoFactorCodeExpiresAt: null,
      twoFactorChallengeId: null,
      twoFactorFailedAttempts: 0,
    };

    let isValid = false;

    if (inputs.method === Methods.TOTP) {
      if (!currentUser.twoFactorPendingSecret) {
        throw Errors.SETUP_NOT_STARTED;
      }

      const step = verifyTotp(currentUser.twoFactorPendingSecret, inputs.code);

      if (step !== null) {
        isValid = true;

        Object.assign(values, {
          twoFactorSecret: currentUser.twoFactorPendingSecret,
          twoFactorLastUsedStep: step,
        });
      }
    } else {
      if (!currentUser.twoFactorCodeHash) {
        throw Errors.SETUP_NOT_STARTED;
      }

      isValid = verifyEmailCode(
        inputs.code,
        'setup',
        currentUser.twoFactorCodeHash,
        currentUser.twoFactorCodeExpiresAt,
        sails.config.session.secret,
      );

      if (isValid) {
        Object.assign(values, {
          twoFactorSecret: null,
          twoFactorLastUsedStep: null,
        });
      }
    }

    if (!isValid) {
      await User.updateOne({ id: currentUser.id }).set({
        twoFactorFailedAttempts: currentUser.twoFactorFailedAttempts + 1,
      });

      throw Errors.INVALID_TWO_FACTOR_CODE;
    }

    await User.updateOne({ id: currentUser.id }).set(values);

    const user = await sails.helpers.users.getOne(currentUser.id);

    await sails.helpers.twoFactor.broadcastUserUpdate.with({
      user,
      request: this.req,
    });

    return {
      item: user,
    };
  },
};
