/**
 * Calls Planka's own REST API in-process (Sails virtual requests) with the caller's token, so
 * MCP write tools go through exactly the same controllers, permission checks, socket broadcasts,
 * activity log and notifications as the web app.
 */

class ApiError extends Error {
  constructor(message, status, code) {
    super(message);

    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const request = (ctx, method, url, data) =>
  new Promise((resolve, reject) => {
    sails.request(
      {
        method,
        url: `/api${url}`,
        headers: {
          authorization: `Bearer ${ctx.token}`,
          'content-type': 'application/json',
          // Lets controllers label what an AI assistant did (e.g. "via AI assistant" on comments)
          'x-planka-client': 'mcp',
        },
        data,
      },
      (error, response, body) => {
        if (error) {
          const errorBody = error.body || body || {};
          const status = error.status || (response && response.statusCode) || 500;

          reject(
            new ApiError(
              (errorBody && errorBody.message) || error.message || 'Request failed',
              status,
              errorBody && errorBody.code,
            ),
          );

          return;
        }

        const status = response && response.statusCode;

        if (status && status >= 400) {
          reject(
            new ApiError((body && body.message) || 'Request failed', status, body && body.code),
          );
          return;
        }

        resolve(typeof body === 'string' ? JSON.parse(body || '{}') : body);
      },
    );
  });

module.exports = {
  ApiError,
  // Virtual requests don't parse query strings reliably: pass GET parameters as data
  get: (ctx, url, params) => request(ctx, 'GET', url, params),
  post: (ctx, url, data) => request(ctx, 'POST', url, data || {}),
  patch: (ctx, url, data) => request(ctx, 'PATCH', url, data || {}),
  delete: (ctx, url, data) => request(ctx, 'DELETE', url, data),
};
