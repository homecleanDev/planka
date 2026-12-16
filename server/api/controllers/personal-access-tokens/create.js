const { Prefixes, generateToken, getTokenHint, hashToken } = require('../../../utils/api-tokens');

const MAX_TOKENS_PER_USER = 25;

const Errors = {
  TOO_MANY_TOKENS: {
    tooManyTokens: `You can have at most ${MAX_TOKENS_PER_USER} personal access tokens`,
  },
};

const SCOPES = ['read', 'write'];

const scopesValidator = (value) =>
  _.isArray(value) &&
  value.length > 0 &&
  value.includes('read') &&
  value.every((scope) => SCOPES.includes(scope));

module.exports = {
  inputs: {
    name: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 64,
      required: true,
    },
    scopes: {
      type: 'json',
      custom: scopesValidator,
      defaultsTo: ['read', 'write'],
    },
  },

  exits: {
    tooManyTokens: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const count = await PersonalAccessToken.count({
      userId: currentUser.id,
    });

    if (count >= MAX_TOKENS_PER_USER) {
      throw Errors.TOO_MANY_TOKENS;
    }

    const token = generateToken(Prefixes.PERSONAL);

    const personalAccessToken = await PersonalAccessToken.create({
      name: inputs.name.trim(),
      tokenHash: hashToken(token),
      tokenHint: getTokenHint(token),
      scopes: _.uniq(inputs.scopes),
      userId: currentUser.id,
    }).fetch();

    return {
      item: personalAccessToken,
      included: {
        // Shown once; only the hash is stored
        token,
      },
    };
  },
};
