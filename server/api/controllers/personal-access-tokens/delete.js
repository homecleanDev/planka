const Errors = {
  PERSONAL_ACCESS_TOKEN_NOT_FOUND: {
    personalAccessTokenNotFound: 'Personal access token not found',
  },
};

module.exports = {
  inputs: {
    id: {
      type: 'string',
      regex: /^[0-9]+$/,
      required: true,
    },
  },

  exits: {
    personalAccessTokenNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const criteria = {
      id: inputs.id,
    };

    if (!currentUser.isAdmin) {
      criteria.userId = currentUser.id;
    }

    const personalAccessToken = await PersonalAccessToken.destroyOne(criteria);

    if (!personalAccessToken) {
      throw Errors.PERSONAL_ACCESS_TOKEN_NOT_FOUND;
    }

    return {
      item: personalAccessToken,
    };
  },
};
