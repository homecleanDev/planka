const Errors = {
  USER_NOT_FOUND: {
    userNotFound: 'User not found',
  },
};

/**
 * Admin action: deletes all personal access tokens and OAuth grants of a user, cutting off
 * their MCP / API access immediately.
 */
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
    const user = await sails.helpers.users.getOne(inputs.id);

    if (!user) {
      throw Errors.USER_NOT_FOUND;
    }

    const result = await sails.helpers.apiTokens.revokeAllForUser(user.id);

    return {
      item: {
        userId: user.id,
        ...result,
      },
    };
  },
};
