const {
  verifyConsentRequest,
  createAuthorizationCode,
  buildRedirectUrl,
} = require('../../../mcp/oauth-provider');

const Errors = {
  INVALID_REQUEST: {
    invalidRequest: 'This authorization request is invalid or has expired',
  },
};

/**
 * The logged-in user approves or denies an OAuth authorization request. Returns the URL the
 * browser must be sent to (the client's redirect_uri with either a code or an error).
 */
module.exports = {
  inputs: {
    request: {
      type: 'string',
      required: true,
    },
    approve: {
      type: 'boolean',
      required: true,
    },
  },

  exits: {
    invalidRequest: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const consentRequest = verifyConsentRequest(inputs.request);

    if (!consentRequest) {
      throw Errors.INVALID_REQUEST;
    }

    const client = await OauthClient.findOne({
      clientId: consentRequest.clientId,
    });

    if (!client) {
      throw Errors.INVALID_REQUEST;
    }

    if (!inputs.approve) {
      return {
        item: {
          redirectUrl: buildRedirectUrl(consentRequest.redirectUri, {
            error: 'access_denied',
            error_description: 'The user denied the request',
            state: consentRequest.state,
          }),
        },
      };
    }

    const redirectUrl = await createAuthorizationCode(consentRequest, currentUser);

    return {
      item: {
        redirectUrl,
      },
    };
  },
};
