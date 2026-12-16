/**
 * HTTP Server Settings
 * (sails.config.http)
 *
 * Configuration for the underlying HTTP server in Sails.
 * (for additional recommended settings, see `config/env/production.js`)
 *
 * For more information on configuration, check out:
 * https://sailsjs.com/config/http
 */

module.exports.http = {
  /**
   *
   * Sails/Express middleware to run for every HTTP request.
   * (Only applies to HTTP requests -- not virtual WebSocket requests.)
   *
   * https://sailsjs.com/documentation/concepts/middleware
   *
   */

  middleware: {
    /**
     *
     * The order in which middleware should be run for HTTP requests.
     * (This Sails app's routes are handled by the "router" middleware below.)
     *
     */

    order: [
      'mcp',
      'cookieParser',
      'session',
      'bodyParser',
      'compress',
      'poweredBy',
      'router',
      'www',
      'favicon',
    ],

    /**
     * MCP endpoint (`/mcp`) and its OAuth 2.1 authorization server. Runs before the body parser
     * because the MCP SDK parses request bodies itself. Loaded lazily so Sails globals exist.
     */
    mcp: (req, res, next) =>
      // eslint-disable-next-line global-require
      require('../mcp').middleware(req, res, next),
  },
};
