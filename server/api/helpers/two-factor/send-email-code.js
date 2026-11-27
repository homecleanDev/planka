const {
  EMAIL_CODE_TTL,
  EMAIL_CODE_RESEND_INTERVAL,
  generateEmailCode,
  hashEmailCode,
} = require('../../../utils/twoFactor');

const Purposes = {
  SETUP: 'setup',
  LOGIN: 'login',
};

module.exports = {
  inputs: {
    user: {
      type: 'ref',
      required: true,
    },
    purpose: {
      type: 'string',
      isIn: Object.values(Purposes),
      required: true,
    },
    force: {
      type: 'boolean',
      defaultsTo: false,
    },
  },

  exits: {
    emailNotConfigured: {},
    tooManyRequests: {},
  },

  async fn(inputs) {
    const { user } = inputs;

    if (!sails.hooks.smtp.isActive()) {
      throw 'emailNotConfigured';
    }

    if (
      !inputs.force &&
      user.twoFactorCodeSentAt &&
      Date.now() - new Date(user.twoFactorCodeSentAt).getTime() < EMAIL_CODE_RESEND_INTERVAL
    ) {
      throw 'tooManyRequests';
    }

    const code = generateEmailCode();
    const now = new Date();

    await User.updateOne({
      id: user.id,
    }).set({
      twoFactorCodeHash: hashEmailCode(code, inputs.purpose, sails.config.session.secret),
      twoFactorCodeExpiresAt: new Date(now.getTime() + EMAIL_CODE_TTL).toISOString(),
      twoFactorCodeSentAt: now.toISOString(),
      ...(inputs.purpose === Purposes.SETUP && {
        twoFactorFailedAttempts: 0,
      }),
    });

    const minutes = Math.round(EMAIL_CODE_TTL / 60000);

    const subject =
      inputs.purpose === Purposes.SETUP
        ? 'Your Planka two-factor authentication setup code'
        : 'Your Planka verification code';

    await sails.helpers.utils.sendEmail.with({
      subject,
      to: user.email,
      html:
        `<p>Hi ${_.escape(user.name)},</p>` +
        `<p>Your verification code is:</p>` +
        `<p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">${code}</p>` +
        `<p>This code expires in ${minutes} minutes. ` +
        `If you didn't request it, you can ignore this email, but consider changing your password.</p>`,
    });
  },
};
