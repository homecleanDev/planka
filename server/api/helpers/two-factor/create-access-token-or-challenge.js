const jwt = require('jsonwebtoken');
const { v4: uuid } = require('uuid');

const { CHALLENGE_TTL, Methods } = require('../../../utils/twoFactor');
const { getRemoteAddress } = require('../../../utils/remoteAddress');

/**
 * Called after the first factor (password or OIDC) succeeded.
 * - Without 2FA configured: creates a session and returns `{ item: accessToken }`.
 * - With 2FA configured: returns `{ item: null, twoFactor: { token, method } }`. The token is a
 *   short-lived challenge (not an access token) that must be exchanged together with a valid
 *   code at `POST /api/access-tokens/verify-two-factor`.
 */
module.exports = {
  inputs: {
    user: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const { user, request } = inputs;

    if (user.isSystem) {
      throw new Error('System users cannot sign in');
    }

    if (!user.twoFactorMethod) {
      const accessToken = sails.helpers.utils.createToken(user.id);

      await Session.create({
        accessToken,
        remoteAddress: getRemoteAddress(request),
        userId: user.id,
        userAgent: request.headers['user-agent'],
      });

      return {
        item: accessToken,
      };
    }

    const challengeId = uuid();

    const updatedUser = await User.updateOne({
      id: user.id,
    }).set({
      twoFactorChallengeId: challengeId,
      twoFactorFailedAttempts: 0,
    });

    if (user.twoFactorMethod === Methods.EMAIL) {
      try {
        await sails.helpers.twoFactor.sendEmailCode.with({
          user: updatedUser,
          purpose: 'login',
          force: true,
        });
      } catch (error) {
        sails.log.error(`Unable to send two-factor email code: ${error}`);
      }
    }

    const token = jwt.sign(
      {
        sub: user.id,
        jti: challengeId,
        typ: '2fa',
      },
      sails.config.session.secret,
      {
        expiresIn: CHALLENGE_TTL,
      },
    );

    return {
      item: null,
      twoFactor: {
        token,
        method: user.twoFactorMethod,
      },
    };
  },
};
