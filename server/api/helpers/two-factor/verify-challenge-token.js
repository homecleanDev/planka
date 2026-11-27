const jwt = require('jsonwebtoken');

/**
 * Resolves a two-factor challenge token (issued at login) to the user it belongs to.
 * Fails if the token is invalid/expired or was superseded by a newer login attempt.
 */
module.exports = {
  inputs: {
    token: {
      type: 'string',
      required: true,
    },
  },

  exits: {
    invalidToken: {},
  },

  async fn(inputs) {
    let payload;
    try {
      payload = jwt.verify(inputs.token, sails.config.session.secret);
    } catch (error) {
      throw 'invalidToken';
    }

    if (payload.typ !== '2fa' || !payload.jti || !payload.sub) {
      throw 'invalidToken';
    }

    const user = await sails.helpers.users.getOne(payload.sub);

    if (!user || !user.twoFactorMethod || user.twoFactorChallengeId !== payload.jti) {
      throw 'invalidToken';
    }

    return user;
  },
};
