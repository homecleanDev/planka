/**
 * current-user hook
 *
 * @description :: A hook definition. Extends Sails by adding shadow routes, implicit actions,
 *                 and/or initialization logic.
 * @docs        :: https://sailsjs.com/docs/concepts/extending-sails/hooks
 */

const { getTokenType } = require('../../../utils/api-tokens');

// Account-security and token-management endpoints can only be used with a real login session,
// never with a personal access token or an OAuth token (prevents privilege escalation).
const API_TOKEN_BLOCKED_PATHS = [
  /^\/api\/access-tokens/,
  /^\/api\/users\/[^/]+\/(password|email|username|impersonate|two-factor|api-access)/,
  /^\/api\/users\/me\/(two-factor|personal-access-tokens|oauth-grants)/,
  /^\/api\/personal-access-tokens/,
  /^\/api\/oauth\//,
];

// User and group management (create/update/delete users, roles) also needs a login session
const API_TOKEN_BLOCKED_WRITE_PATHS = [/^\/api\/(users|groups)(\/|$)/];

const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];

module.exports = function defineCurrentUserHook(sails) {
  const TOKEN_PATTERN = /^Bearer /;

  const getUser = async (accessToken) => {
    let payload;
    try {
      payload = sails.helpers.utils.verifyToken(accessToken);
    } catch (error) {
      return null;
    }

    const session = await Session.findOne({
      accessToken,
      deletedAt: null,
    });

    if (!session) {
      return null;
    }

    const user = await sails.helpers.users.getOne(payload.subject);

    if (user && user.passwordChangedAt > payload.issuedAt) {
      return null;
    }

    // System users (e.g. "Planka AI") can never authenticate
    if (user && user.isSystem) {
      return null;
    }

    return user;
  };

  return {
    /**
     * Runs when this Sails app loads/lifts.
     */

    async initialize() {
      sails.log.info('Initializing custom hook (`current-user`)');
    },

    routes: {
      before: {
        '/api/*': {
          async fn(req, res, next) {
            const { authorization: authorizationHeader } = req.headers;

            if (authorizationHeader && TOKEN_PATTERN.test(authorizationHeader)) {
              const accessToken = authorizationHeader.replace(TOKEN_PATTERN, '');

              // Personal access tokens (plk_…) and OAuth access tokens (plka_…)
              if (getTokenType(accessToken)) {
                const resolved = await sails.helpers.apiTokens.resolve(accessToken);

                if (resolved && !req.isSocket) {
                  const path = (req.path || req.url || '').split('?')[0];

                  const isBlocked =
                    API_TOKEN_BLOCKED_PATHS.some((pattern) => pattern.test(path)) ||
                    (!READ_METHODS.includes(req.method) &&
                      API_TOKEN_BLOCKED_WRITE_PATHS.some((pattern) => pattern.test(path)));

                  if (isBlocked) {
                    return res.status(403).json({
                      code: 'E_FORBIDDEN',
                      message: 'This endpoint requires a login session',
                    });
                  }

                  if (
                    !READ_METHODS.includes(req.method) &&
                    !resolved.scopes.includes(PersonalAccessToken.Scopes.WRITE)
                  ) {
                    return res.status(403).json({
                      code: 'E_FORBIDDEN',
                      message: 'This token is read-only',
                    });
                  }

                  Object.assign(req, {
                    apiToken: {
                      ...resolved,
                      // 'mcp' = an AI assistant through the MCP server, 'api' = scripts and other clients
                      via: req.headers['x-planka-client'] === 'mcp' ? 'mcp' : 'api',
                    },
                    currentUser: resolved.user,
                  });
                }

                return next();
              }

              const currentUser = await getUser(accessToken);

              if (currentUser) {
                Object.assign(req, {
                  accessToken,
                  currentUser,
                });

                if (req.isSocket) {
                  sails.sockets.join(req, `@accessToken:${accessToken}`);
                  sails.sockets.join(req, `@user:${currentUser.id}`);
                }
              }
            }

            return next();
          },
        },
        '/attachments/*': {
          async fn(req, res, next) {
            const { accessToken } = req.cookies;

            if (accessToken) {
              const currentUser = await getUser(accessToken);

              if (currentUser) {
                Object.assign(req, {
                  accessToken,
                  currentUser,
                });
              }
            }

            return next();
          },
        },
      },
    },
  };
};
