const { verifyConsentRequest } = require('../../../mcp/oauth-provider');

const Errors = {
  INVALID_REQUEST: {
    invalidRequest: 'This authorization request is invalid or has expired',
  },
};

/**
 * Describes a pending OAuth authorization request so the consent page can show who is asking
 * for access. Requires a normal login session.
 */
module.exports = {
  inputs: {
    request: {
      type: 'string',
      required: true,
    },
  },

  exits: {
    invalidRequest: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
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

    let redirectHost = null;
    try {
      redirectHost = new URL(consentRequest.redirectUri).host;
    } catch (error) {
      throw Errors.INVALID_REQUEST;
    }

    return {
      item: {
        clientName: client.clientName || 'An application',
        clientUri: (client.metadata && client.metadata.client_uri) || null,
        redirectHost,
        scopes: consentRequest.scopes,
      },
    };
  },
};
