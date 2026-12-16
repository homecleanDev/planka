/**
 * MCP (Model Context Protocol) endpoint and OAuth 2.1 authorization server.
 *
 * Mounted as Express middleware in config/http.js (before Sails' body parser and router):
 *
 *   POST /mcp                                     Streamable HTTP, stateless
 *   GET  /.well-known/oauth-protected-resource/mcp  RFC 9728
 *   GET  /.well-known/oauth-authorization-server    RFC 8414
 *   POST /register                                  Dynamic client registration (RFC 7591)
 *   GET  /authorize                                 -> redirects to the consent page
 *   POST /token, POST /revoke
 *
 * Authentication: `Authorization: Bearer <token>` where the token is either a personal access
 * token (plk_…) or an OAuth access token (plka_…). Both are resolved to the user on every
 * request, so revoked tokens and deleted users stop working immediately.
 */

const express = require('express');
const {
  StreamableHTTPServerTransport,
} = require('@modelcontextprotocol/sdk/server/streamableHttp.js'); // eslint-disable-line import/no-unresolved, import/extensions
const {
  mcpAuthRouter,
  getOAuthProtectedResourceMetadataUrl,
} = require('@modelcontextprotocol/sdk/server/auth/router.js'); // eslint-disable-line import/no-unresolved, import/extensions

const { provider, SCOPES } = require('./oauth-provider');
const { createServer } = require('./server');
const rateLimiter = require('./rate-limiter');

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

const setCorsHeaders = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID',
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, WWW-Authenticate');
};

const jsonRpcError = (res, status, code, message) =>
  res.status(status).json({
    jsonrpc: '2.0',
    error: {
      code,
      message,
    },
    id: null,
  });

const buildRouter = () => {
  const router = express.Router();

  const baseUrl = sails.config.custom.baseUrl.replace(/\/+$/, '');
  const mcpUrl = new URL(`${baseUrl}/mcp`);
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(mcpUrl);

  try {
    router.use(
      mcpAuthRouter({
        provider,
        issuerUrl: new URL(baseUrl),
        resourceServerUrl: mcpUrl,
        scopesSupported: SCOPES,
        resourceName: 'Planka',
        clientRegistrationOptions: {
          // Connectors keep working until the user disconnects them
          clientSecretExpirySeconds: 0,
        },
      }),
    );
  } catch (error) {
    // e.g. BASE_URL is plain http on a non-localhost host: OAuth requires https
    sails.log.warn(`MCP OAuth is disabled (${error.message}). Personal access tokens still work.`);
  }

  const unauthorized = (res, description) => {
    res.setHeader(
      'WWW-Authenticate',
      `Bearer error="invalid_token", error_description="${description}", resource_metadata="${resourceMetadataUrl}"`,
    );

    return res.status(401).json({
      error: 'invalid_token',
      error_description: description,
    });
  };

  router.all('/mcp', express.json({ limit: '4mb' }), async (req, res) => {
    setCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return jsonRpcError(res, 405, -32000, 'Method not allowed (stateless server: use POST)');
    }

    const match = BEARER_PATTERN.exec(req.headers.authorization || '');

    if (!match) {
      return unauthorized(res, 'Missing access token');
    }

    const token = match[1].trim();

    let resolved;
    try {
      resolved = await sails.helpers.apiTokens.resolve(token);
    } catch (error) {
      sails.log.error(`MCP token resolution failed: ${error}`);
      return jsonRpcError(res, 500, -32603, 'Internal error');
    }

    if (!resolved) {
      return unauthorized(res, 'Invalid, expired or revoked access token');
    }

    const limit = rateLimiter.hit(`${resolved.type}:${resolved.tokenId}`);
    res.setHeader('RateLimit-Limit', limit.limit);
    res.setHeader('RateLimit-Remaining', limit.remaining);

    if (!limit.allowed) {
      res.setHeader('Retry-After', limit.retryAfterSeconds);
      return jsonRpcError(res, 429, -32000, 'Too many requests, slow down');
    }

    const server = createServer({
      user: resolved.user,
      scopes: resolved.scopes,
      token,
      tokenType: resolved.type,
      tokenId: resolved.tokenId,
      clientId: resolved.clientId,
    });

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => {
      transport.close();
      server.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      sails.log.error(`MCP request failed: ${error && error.stack}`);

      if (!res.headersSent) {
        jsonRpcError(res, 500, -32603, 'Internal error');
      }
    }

    return undefined;
  });

  return router;
};

let router;

const middleware = (req, res, next) => {
  if (!sails.config.custom.mcpEnabled) {
    return next();
  }

  if (!router) {
    router = buildRouter();
  }

  return router(req, res, next);
};

module.exports = {
  middleware,
};
