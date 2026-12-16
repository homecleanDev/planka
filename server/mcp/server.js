const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js'); // eslint-disable-line import/no-unresolved, import/extensions

const readTools = require('./tools/read');
const writeTools = require('./tools/write');
const prompts = require('./prompts');
const { getAccess, AccessError } = require('./access');
const { ApiError } = require('./api');

const SERVER_INFO = {
  name: 'planka',
  title: 'Planka',
  version: '1.0.0',
};

const INSTRUCTIONS = [
  'Planka is a kanban board. Projects contain boards, boards contain lists (columns), lists contain cards (tickets).',
  'You act as the signed-in user and only see projects and boards that user can access.',
  'For "what should I work on" questions use suggest_today_focus or get_my_work. Use get_board to discover list and label IDs before creating or moving cards.',
  'Due dates are ISO 8601. Ask the user before deleting anything.',
].join(' ');

const toErrorResult = (error) => {
  let message = error && error.message ? error.message : 'Unexpected error';

  if (error instanceof ApiError && error.status === 404) {
    message = `Not found or not accessible: ${message}`;
  } else if (error instanceof ApiError && error.status === 403) {
    message = `Not allowed: ${message}`;
  }

  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: message,
      },
    ],
  };
};

/**
 * Builds a fresh MCP server bound to the authenticated caller (stateless: one per request).
 */
const createServer = (ctx) => {
  const server = new McpServer(SERVER_INFO, {
    instructions: INSTRUCTIONS,
  });

  let accessPromise;
  const fullCtx = {
    ...ctx,
    getAccess: () => {
      accessPromise = accessPromise || getAccess(ctx.user);
      return accessPromise;
    },
  };

  const tools = ctx.scopes.includes('write') ? [...readTools, ...writeTools] : readTools;

  tools.forEach((tool) => {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: {
          title: tool.title,
          ...tool.annotations,
        },
      },
      async (args) => {
        const startedAt = Date.now();

        try {
          const result = await tool.handler(fullCtx, args || {});

          sails.log.info(
            `MCP ${tool.name} ok user=${ctx.user.id} via=${ctx.tokenType}:${ctx.tokenId} ${
              Date.now() - startedAt
            }ms`,
          );

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result),
              },
            ],
          };
        } catch (error) {
          const isExpected = error instanceof AccessError || error instanceof ApiError;

          (isExpected ? sails.log.info : sails.log.warn)(
            `MCP ${tool.name} error user=${ctx.user.id} via=${ctx.tokenType}:${ctx.tokenId}: ${
              error && error.message
            }`,
          );

          return toErrorResult(error);
        }
      },
    );
  });

  prompts.forEach((prompt) => {
    server.registerPrompt(
      prompt.name,
      {
        title: prompt.title,
        description: prompt.description,
        argsSchema: prompt.argsSchema,
      },
      prompt.handler,
    );
  });

  return server;
};

module.exports = {
  createServer,
};
