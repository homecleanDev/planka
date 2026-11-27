const { buildOtpauthUrl, generateTotpSecret } = require('../../../utils/twoFactor');

const TOTP_ISSUER = 'Planka';

module.exports = {
  async fn() {
    const { currentUser } = this.req;

    const secret = generateTotpSecret();

    await User.updateOne({
      id: currentUser.id,
    }).set({
      twoFactorPendingSecret: secret,
      twoFactorFailedAttempts: 0,
    });

    return {
      item: {
        secret,
        otpauthUrl: buildOtpauthUrl(secret, currentUser.email, TOTP_ISSUER),
      },
    };
  },
};
