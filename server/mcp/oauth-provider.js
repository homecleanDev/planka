/**
 * OAuth 2.1 authorization server provider for the MCP SDK's `mcpAuthRouter`, backed by Planka's
 * database. Used by remote MCP clients such as claude.ai custom connectors and ChatGPT.
 *
 * - Clients register dynamically (RFC 7591)
 * - Authorization code flow with PKCE (S256, verified by the SDK)
 * - The user approves access on Planka's consent page, behind the normal login (password, OIDC,
 *   2FA all apply)
 * - Access tokens live 1 hour, refresh tokens 30 days and rotate on every use
 * - Every token resolves to a user on each request; deleting the user (or the grant) revokes it
 */

const jwt = require('jsonwebtoken');
const {
  InvalidGrantError,
  InvalidTokenError,
  InvalidScopeError,
} = require('@modelcontextprotocol/sdk/server/auth/errors.js'); // eslint-disable-line import/no-unresolved, import/extensions

const { encrypt, decrypt } = require('../utils/crypto');
const { Prefixes, generateToken, hashToken } = require('../utils/api-tokens');

const SCOPES = ['read', 'write'];
const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const AUTHORIZATION_CODE_TTL_SECONDS = 10 * 60;
const CONSENT_REQUEST_TTL_SECONDS = 10 * 60;
const CONSENT_REQUEST_TYPE = 'oauth-consent';

const normalizeScopes = (scopes) => {
  const requested = (scopes || []).filter(Boolean);

  if (requested.length === 0) {
    return [...SCOPES];
  }

  const known = requested.filter((scope) => SCOPES.includes(scope));

  if (known.length === 0) {
    throw new InvalidScopeError(`Supported scopes: ${SCOPES.join(' ')}`);
  }

  // "write" always implies "read"
  return _.uniq(['read', ...known]);
};

const toClientInformation = (record) => {
  if (!record) {
    return undefined;
  }

  return {
    ...record.metadata,
    client_id: record.clientId,
    client_secret: record.clientSecretEncrypted ? decrypt(record.clientSecretEncrypted) : undefined,
  };
};

const issueTokens = (scopes) => {
  const accessToken = generateToken(Prefixes.OAUTH_ACCESS);
  const refreshToken = generateToken(Prefixes.OAUTH_REFRESH);
  const now = Date.now();

  return {
    accessToken,
    refreshToken,
    values: {
      accessTokenHash: hashToken(accessToken),
      accessTokenExpiresAt: new Date(now + ACCESS_TOKEN_TTL_SECONDS * 1000).toISOString(),
      refreshTokenHash: hashToken(refreshToken),
      refreshTokenExpiresAt: new Date(now + REFRESH_TOKEN_TTL_SECONDS * 1000).toISOString(),
    },
    response: {
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: scopes.join(' '),
    },
  };
};

const assertActiveUser = async (userId) => {
  const user = await sails.helpers.users.getOne(userId);

  if (!user || user.isSystem) {
    throw new InvalidGrantError('User no longer exists');
  }

  return user;
};

/* Consent requests: the authorization parameters travel to the consent page as a signed JWT */

const signConsentRequest = (client, params) =>
  jwt.sign(
    {
      typ: CONSENT_REQUEST_TYPE,
      cid: client.client_id,
      ru: params.redirectUri,
      cc: params.codeChallenge,
      sc: normalizeScopes(params.scopes),
      st: params.state,
      rs: params.resource ? params.resource.href : undefined,
    },
    sails.config.session.secret,
    {
      expiresIn: CONSENT_REQUEST_TTL_SECONDS,
    },
  );

const verifyConsentRequest = (token) => {
  let payload;
  try {
    payload = jwt.verify(token, sails.config.session.secret);
  } catch (error) {
    return null;
  }

  if (!payload || payload.typ !== CONSENT_REQUEST_TYPE) {
    return null;
  }

  return {
    clientId: payload.cid,
    redirectUri: payload.ru,
    codeChallenge: payload.cc,
    scopes: payload.sc,
    state: payload.st,
    resource: payload.rs,
  };
};

const buildRedirectUrl = (redirectUri, params) => {
  const url = new URL(redirectUri);

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, value);
    }
  });

  return url.href;
};

/**
 * Called by the consent controller once the logged-in user approves.
 */
const createAuthorizationCode = async (consentRequest, user) => {
  const code = generateToken(Prefixes.OAUTH_CODE);

  await OauthAuthorizationCode.create({
    codeHash: hashToken(code),
    clientId: consentRequest.clientId,
    userId: user.id,
    codeChallenge: consentRequest.codeChallenge,
    redirectUri: consentRequest.redirectUri,
    scopes: consentRequest.scopes,
    resource: consentRequest.resource || null,
    expiresAt: new Date(Date.now() + AUTHORIZATION_CODE_TTL_SECONDS * 1000).toISOString(),
  });

  return buildRedirectUrl(consentRequest.redirectUri, {
    code,
    state: consentRequest.state,
  });
};

const provider = {
  clientsStore: {
    async getClient(clientId) {
      const record = await OauthClient.findOne({
        clientId,
      });

      return toClientInformation(record);
    },

    async registerClient(client) {
      const { client_id: clientId, client_secret: clientSecret, ...metadata } = client;

      const record = await OauthClient.create({
        clientId,
        clientSecretEncrypted: clientSecret ? encrypt(clientSecret) : null,
        clientName: (metadata.client_name || '').slice(0, 128) || null,
        metadata,
      }).fetch();

      return toClientInformation(record);
    },
  },

  async authorize(client, params, res) {
    const request = signConsentRequest(client, params);

    res.redirect(
      302,
      `${sails.config.custom.clientUrl}/oauth/consent?request=${encodeURIComponent(request)}`,
    );
  },

  async challengeForAuthorizationCode(client, authorizationCode) {
    const record = await OauthAuthorizationCode.findOne({
      codeHash: hashToken(authorizationCode),
      clientId: client.client_id,
    });

    if (!record) {
      throw new InvalidGrantError('Invalid authorization code');
    }

    return record.codeChallenge;
  },

  async exchangeAuthorizationCode(client, authorizationCode, codeVerifier, redirectUri) {
    // Single use: the code is deleted as it is redeemed
    const record = await OauthAuthorizationCode.destroyOne({
      codeHash: hashToken(authorizationCode),
      clientId: client.client_id,
    });

    if (!record) {
      throw new InvalidGrantError('Invalid authorization code');
    }

    if (new Date(record.expiresAt) <= new Date()) {
      throw new InvalidGrantError('Authorization code expired');
    }

    if (redirectUri && redirectUri !== record.redirectUri) {
      throw new InvalidGrantError('redirect_uri does not match');
    }

    await assertActiveUser(record.userId);

    const tokens = issueTokens(record.scopes);

    await OauthGrant.create({
      ...tokens.values,
      clientId: client.client_id,
      userId: record.userId,
      scopes: record.scopes,
      resource: record.resource || null,
    });

    return tokens.response;
  },

  async exchangeRefreshToken(client, refreshToken, scopes) {
    const refreshTokenHash = hashToken(refreshToken);

    const grant = await OauthGrant.findOne({
      refreshTokenHash,
      clientId: client.client_id,
    });

    if (!grant || new Date(grant.refreshTokenExpiresAt) <= new Date()) {
      throw new InvalidGrantError('Invalid refresh token');
    }

    try {
      await assertActiveUser(grant.userId);
    } catch (error) {
      await OauthGrant.destroyOne({ id: grant.id });
      throw error;
    }

    let nextScopes = grant.scopes;
    if (scopes && scopes.length > 0) {
      nextScopes = normalizeScopes(scopes).filter((scope) => grant.scopes.includes(scope));
    }

    const tokens = issueTokens(nextScopes);

    // Rotation: only succeeds if the old refresh token is still current (prevents reuse races)
    const updated = await OauthGrant.updateOne({
      id: grant.id,
      refreshTokenHash,
    }).set({
      ...tokens.values,
      scopes: nextScopes,
    });

    if (!updated) {
      throw new InvalidGrantError('Invalid refresh token');
    }

    return tokens.response;
  },

  async verifyAccessToken(token) {
    const resolved = await sails.helpers.apiTokens.resolve(token);

    if (!resolved || resolved.type !== 'oauth') {
      throw new InvalidTokenError('Invalid or expired access token');
    }

    return {
      token,
      clientId: resolved.clientId,
      scopes: resolved.scopes,
      extra: {
        userId: resolved.user.id,
      },
    };
  },

  async revokeToken(client, request) {
    const tokenHash = hashToken(request.token);

    await OauthGrant.destroy({
      clientId: client.client_id,
      or: [{ accessTokenHash: tokenHash }, { refreshTokenHash: tokenHash }],
    });
  },
};

module.exports = {
  SCOPES,
  provider,
  verifyConsentRequest,
  createAuthorizationCode,
  buildRedirectUrl,
};
