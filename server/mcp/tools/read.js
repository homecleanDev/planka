const { z } = require('zod');

const api = require('../api');
const { assertBoard, assertCard, assertProject, getBoardRole } = require('../access');
const {
  queryCards,
  serializeCards,
  getBoardUrl,
  getCardUrl,
  getDayBoundaries,
  toIso,
  MAX_LIMIT,
} = require('../cards');
const { isValidTimezone } = require('../../utils/timezone');

const id = (description) =>
  z
    .string()
    .regex(/^[0-9]+$/, 'Must be a numeric Planka ID')
    .describe(description);

const limitSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_LIMIT)
  .optional()
  .describe(`Maximum number of results (default 50, max ${MAX_LIMIT})`);

const offsetSchema = z
  .number()
  .int()
  .min(0)
  .optional()
  .describe('Number of results to skip (use nextOffset from a previous response)');

const timezoneSchema = z
  .string()
  .refine(isValidTimezone, 'Must be an IANA timezone such as "Asia/Manila"')
  .optional()
  .describe(
    'IANA timezone used to decide what "today" means, e.g. "Asia/Manila". Defaults to the server timezone.',
  );

const READ_ONLY = {
  readOnlyHint: true,
  openWorldHint: false,
};

const resolveTimezone = (timezone) => timezone || sails.config.custom.defaultTimezone || 'UTC';

const getScopeBoardIds = (access, { boardId, projectId }) => {
  if (boardId) {
    assertBoard(access, boardId);
    return [boardId];
  }

  if (projectId) {
    assertProject(access, projectId);
    return access.boards.filter((board) => board.projectId === projectId).map((board) => board.id);
  }

  return access.boardIds;
};

const serializeUser = (user) => ({
  id: user.id,
  name: user.name,
  username: user.username || null,
  email: user.email,
});

const scopeSchema = {
  scope: z
    .enum(['me', 'all'])
    .optional()
    .describe('"me" (default) = only cards assigned to me, "all" = every card I can see'),
  boardId: id('Limit to one board').optional(),
  projectId: id('Limit to one project').optional(),
};

module.exports = [
  {
    name: 'whoami',
    title: 'Who am I',
    description:
      'Returns the signed-in Planka user, the permissions of this connection and the current server time. Call this first if you need the user ID.',
    inputSchema: {},
    annotations: READ_ONLY,
    async handler(ctx) {
      const access = await ctx.getAccess();

      return {
        user: {
          ...serializeUser(ctx.user),
          isAdmin: ctx.user.isAdmin,
        },
        connection: {
          type: ctx.tokenType,
          scopes: ctx.scopes,
        },
        projects: access.projects.length,
        boards: access.boardIds.length,
        now: new Date().toISOString(),
        defaultTimezone: resolveTimezone(),
      };
    },
  },
  {
    name: 'list_projects',
    title: 'List projects',
    description:
      'Lists the projects the user manages or has boards in, with their boards and the user role on each.',
    inputSchema: {},
    annotations: READ_ONLY,
    async handler(ctx) {
      const access = await ctx.getAccess();

      return {
        projects: access.projects.map((project) => ({
          id: project.id,
          name: project.name,
          isManager: access.managerProjectIds.includes(project.id),
          boards: access.boards
            .filter((board) => board.projectId === project.id)
            .map((board) => ({
              id: board.id,
              name: board.name,
              role: getBoardRole(access, board.id),
              url: getBoardUrl(board.id),
            })),
        })),
      };
    },
  },
  {
    name: 'get_project',
    title: 'Get project',
    description: 'Returns a project with its boards and project managers.',
    inputSchema: {
      projectId: id('Project ID'),
    },
    annotations: READ_ONLY,
    async handler(ctx, { projectId }) {
      const access = await ctx.getAccess();
      const project = assertProject(access, projectId);

      const projectManagers = await sails.helpers.projects.getProjectManagers(project.id);
      const managers = await sails.helpers.users.getMany(
        sails.helpers.utils.mapRecords(projectManagers, 'userId'),
      );

      return {
        id: project.id,
        name: project.name,
        cardFields: (project.cardFields || []).map((field) => field.name),
        managers: managers.map(serializeUser),
        boards: access.boards
          .filter((board) => board.projectId === project.id)
          .map((board) => ({
            id: board.id,
            name: board.name,
            role: getBoardRole(access, board.id),
            url: getBoardUrl(board.id),
          })),
      };
    },
  },
  {
    name: 'list_boards',
    title: 'List boards',
    description: 'Lists the boards the user can access, optionally within one project.',
    inputSchema: {
      projectId: id('Only boards of this project').optional(),
    },
    annotations: READ_ONLY,
    async handler(ctx, { projectId }) {
      const access = await ctx.getAccess();

      if (projectId) {
        assertProject(access, projectId);
      }

      return {
        boards: access.boards
          .filter((board) => !projectId || board.projectId === projectId)
          .map((board) => ({
            id: board.id,
            name: board.name,
            projectId: board.projectId,
            project: access.projectById[board.projectId]
              ? access.projectById[board.projectId].name
              : null,
            role: getBoardRole(access, board.id),
            url: getBoardUrl(board.id),
          })),
      };
    },
  },
  {
    name: 'get_board',
    title: 'Get board',
    description:
      'Returns a board with its lists (columns) and card counts, labels and members with their roles. Use list_cards to get the cards.',
    inputSchema: {
      boardId: id('Board ID'),
    },
    annotations: READ_ONLY,
    async handler(ctx, { boardId }) {
      const access = await ctx.getAccess();
      const board = assertBoard(access, boardId);

      const [lists, labels, boardMemberships, cardCounts] = await Promise.all([
        sails.helpers.boards.getLists(board.id),
        sails.helpers.boards.getLabels(board.id),
        sails.helpers.boards.getBoardMemberships(board.id),
        sails.sendNativeQuery(
          'SELECT list_id, count(*)::int AS count FROM card WHERE board_id = $1 GROUP BY list_id',
          [board.id],
        ),
      ]);

      const users = await sails.helpers.users.getMany(
        sails.helpers.utils.mapRecords(boardMemberships, 'userId'),
      );
      const userById = _.keyBy(users, 'id');
      const countByListId = _.mapValues(
        _.keyBy(cardCounts.rows, (row) => String(row.list_id)),
        'count',
      );

      return {
        id: board.id,
        name: board.name,
        project: access.projectById[board.projectId]
          ? { id: board.projectId, name: access.projectById[board.projectId].name }
          : null,
        myRole: getBoardRole(access, board.id),
        url: getBoardUrl(board.id),
        lists: _.sortBy(lists, 'position').map((list) => ({
          id: list.id,
          name: list.name,
          cardCount: countByListId[list.id] || 0,
        })),
        labels: _.sortBy(labels, 'position').map((label) => ({
          id: label.id,
          name: label.name,
          color: label.color,
        })),
        members: boardMemberships
          .filter((membership) => userById[membership.userId])
          .map((membership) => ({
            ...serializeUser(userById[membership.userId]),
            role: membership.role,
            canComment: membership.role === 'editor' || !!membership.canComment,
          })),
      };
    },
  },
  {
    name: 'list_cards',
    title: 'List cards',
    description:
      'Finds cards across all accessible boards (or one board/list) with filters for labels, members, due dates and text. Results are paginated.',
    inputSchema: {
      boardId: id('Only cards on this board').optional(),
      projectId: id('Only cards in this project').optional(),
      listId: id('Only cards in this list (column)').optional(),
      labelIds: z.array(id('Label ID')).optional().describe('Cards having any of these labels'),
      memberUserIds: z
        .array(id('User ID'))
        .optional()
        .describe('Cards assigned to any of these users'),
      assignedToMe: z.boolean().optional().describe('Only cards assigned to me'),
      dueBefore: z.string().datetime({ offset: true }).optional().describe('ISO 8601 date-time'),
      dueAfter: z.string().datetime({ offset: true }).optional().describe('ISO 8601 date-time'),
      overdue: z.boolean().optional().describe('Only cards whose due date has passed'),
      hasDueDate: z.boolean().optional(),
      query: z
        .string()
        .max(200)
        .optional()
        .describe('Text to search in card names and descriptions'),
      createdAfter: z.string().datetime({ offset: true }).optional(),
      sort: z.enum(['dueDate', 'createdAt', 'updatedAt', 'position']).optional(),
      limit: limitSchema,
      offset: offsetSchema,
    },
    annotations: READ_ONLY,
    async handler(ctx, args) {
      const access = await ctx.getAccess();

      let boardIds = getScopeBoardIds(access, args);

      if (args.listId) {
        const list = await List.findOne(args.listId);

        if (!list || !access.boardById[list.boardId]) {
          throw new Error(`List ${args.listId} not found or not accessible`);
        }

        boardIds = [list.boardId];
      }

      const result = await queryCards({
        ...args,
        boardIds,
        assignedToUserId: args.assignedToMe ? ctx.user.id : undefined,
      });

      return {
        cards: await serializeCards(result.cards, { access }),
        hasMore: result.hasMore,
        nextOffset: result.nextOffset,
      };
    },
  },
  {
    name: 'search_cards',
    title: 'Search cards',
    description: 'Full-text search in card names and descriptions across all accessible boards.',
    inputSchema: {
      query: z.string().min(1).max(200).describe('Text to search for'),
      limit: limitSchema,
      offset: offsetSchema,
    },
    annotations: READ_ONLY,
    async handler(ctx, { query, limit, offset }) {
      const access = await ctx.getAccess();

      const result = await queryCards({
        boardIds: access.boardIds,
        query,
        sort: 'updatedAt',
        limit,
        offset,
      });

      return {
        cards: await serializeCards(result.cards, { access }),
        hasMore: result.hasMore,
        nextOffset: result.nextOffset,
      };
    },
  },
  {
    name: 'get_card',
    title: 'Get card',
    description:
      'Returns everything about a card: description, due date, list, labels, members, custom fields, tasks (checklist), attachments and the latest comments.',
    inputSchema: {
      cardId: id('Card ID'),
    },
    annotations: READ_ONLY,
    async handler(ctx, { cardId }) {
      const access = await ctx.getAccess();
      await assertCard(access, cardId);

      const [cardResponse, actionsResponse] = await Promise.all([
        api.get(ctx, `/cards/${cardId}`),
        api.get(ctx, `/cards/${cardId}/actions`),
      ]);

      const card = cardResponse.item;
      const { cardMemberships, cardLabels, tasks, attachments } = cardResponse.included;

      const [list, labels, members] = await Promise.all([
        List.findOne(card.listId),
        Label.find({ id: sails.helpers.utils.mapRecords(cardLabels, 'labelId') }),
        sails.helpers.users.getMany(sails.helpers.utils.mapRecords(cardMemberships, 'userId')),
      ]);

      const board = access.boardById[card.boardId];
      const commentUsers = _.keyBy(actionsResponse.included.users, 'id');

      return {
        id: card.id,
        name: card.name,
        description: card.description || null,
        dueDate: toIso(card.dueDate),
        isOverdue: !!card.dueDate && new Date(card.dueDate).getTime() < Date.now(),
        project: access.projectById[board.projectId]
          ? access.projectById[board.projectId].name
          : null,
        board: { id: board.id, name: board.name },
        list: list ? { id: list.id, name: list.name } : null,
        labels: labels.map((label) => ({ id: label.id, name: label.name, color: label.color })),
        members: members.map(serializeUser),
        customFields: (card.cardFields || [])
          .filter(
            (field) => field.value !== null && field.value !== undefined && field.value !== '',
          )
          .map((field) => ({ name: field.name, value: field.value })),
        tasks: _.sortBy(tasks, 'position').map((task) => ({
          id: task.id,
          name: task.name,
          isCompleted: task.isCompleted,
        })),
        attachments: attachments.map((attachment) => ({
          id: attachment.id,
          name: attachment.name,
        })),
        isSubscribed: card.isSubscribed,
        createdAt: toIso(card.createdAt),
        updatedAt: toIso(card.updatedAt),
        url: getCardUrl(card.id),
        latestComments: actionsResponse.items
          .filter((action) => action.type === 'commentCard')
          .slice(0, 20)
          .map((action) => ({
            id: action.id,
            author: commentUsers[action.userId] ? commentUsers[action.userId].name : null,
            text: action.data.text,
            createdAt: toIso(action.createdAt),
          })),
      };
    },
  },
  {
    name: 'list_card_comments',
    title: 'List card comments',
    description: 'Returns comments on a card, newest first. Use beforeId to page back.',
    inputSchema: {
      cardId: id('Card ID'),
      beforeId: id('Return comments older than this comment ID').optional(),
    },
    annotations: READ_ONLY,
    async handler(ctx, { cardId, beforeId }) {
      await assertCard(await ctx.getAccess(), cardId);

      const response = await api.get(ctx, `/cards/${cardId}/actions`, {
        ...(beforeId && { beforeId }),
      });
      const userById = _.keyBy(response.included.users, 'id');

      const comments = response.items
        .filter((action) => action.type === 'commentCard')
        .map((action) => ({
          id: action.id,
          author: userById[action.userId] ? userById[action.userId].name : null,
          authorId: action.userId,
          text: action.data.text,
          ...(action.data.via && { via: action.data.via }),
          createdAt: toIso(action.createdAt),
        }));

      return {
        comments,
        nextBeforeId: comments.length > 0 ? _.last(comments).id : null,
      };
    },
  },
  {
    name: 'list_card_activity',
    title: 'List card activity',
    description:
      'Returns the history of a card (created, moved between lists, comments, mentions, reminders), newest first.',
    inputSchema: {
      cardId: id('Card ID'),
      beforeId: id('Return activity older than this ID').optional(),
    },
    annotations: READ_ONLY,
    async handler(ctx, { cardId, beforeId }) {
      await assertCard(await ctx.getAccess(), cardId);

      const response = await api.get(ctx, `/cards/${cardId}/actions`, {
        withDetails: true,
        ...(beforeId && { beforeId }),
      });
      const userById = _.keyBy(response.included.users, 'id');

      const activity = response.items.map((action) => ({
        id: action.id,
        type: action.type,
        by: userById[action.userId] ? userById[action.userId].name : null,
        data: action.data,
        createdAt: toIso(action.createdAt),
      }));

      return {
        activity,
        nextBeforeId: activity.length > 0 ? _.last(activity).id : null,
      };
    },
  },
  {
    name: 'get_my_work',
    title: 'Get my work',
    description:
      "Returns the cards assigned to the signed-in user, grouped into overdue, due today, due in the next 7 days, later, and no due date. Ideal for 'what should I work on?' questions.",
    inputSchema: {
      timezone: timezoneSchema,
    },
    annotations: READ_ONLY,
    async handler(ctx, { timezone }) {
      const access = await ctx.getAccess();
      const tz = resolveTimezone(timezone);
      const { now, local, startOfTomorrow } = getDayBoundaries(tz);
      const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const { cards, hasMore } = await queryCards({
        boardIds: access.boardIds,
        assignedToUserId: ctx.user.id,
        sort: 'dueDate',
        limit: MAX_LIMIT,
      });

      const serialized = await serializeCards(cards, { access });

      const groups = {
        overdue: [],
        dueToday: [],
        dueThisWeek: [],
        later: [],
        noDueDate: [],
      };

      serialized.forEach((card) => {
        if (!card.dueDate) {
          groups.noDueDate.push(card);
          return;
        }

        const dueDate = new Date(card.dueDate);

        if (dueDate < now) {
          groups.overdue.push(card);
        } else if (dueDate < startOfTomorrow) {
          groups.dueToday.push(card);
        } else if (dueDate < weekEnd) {
          groups.dueThisWeek.push(card);
        } else {
          groups.later.push(card);
        }
      });

      return {
        today: `${local.weekday}, ${local.date}`,
        timezone: tz,
        counts: _.mapValues(groups, 'length'),
        ...groups,
        truncated: hasMore,
      };
    },
  },
  {
    name: 'get_upcoming_deadlines',
    title: 'Get upcoming deadlines',
    description: 'Returns cards due within the next N days (default 7), soonest first.',
    inputSchema: {
      days: z.number().int().min(1).max(90).optional().describe('Look-ahead window in days'),
      ...scopeSchema,
      limit: limitSchema,
    },
    annotations: READ_ONLY,
    async handler(ctx, args) {
      const access = await ctx.getAccess();
      const days = args.days || 7;
      const now = new Date();

      const result = await queryCards({
        boardIds: getScopeBoardIds(access, args),
        assignedToUserId: args.scope === 'all' ? undefined : ctx.user.id,
        dueAfter: now.toISOString(),
        dueBefore: new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString(),
        sort: 'dueDate',
        limit: args.limit,
      });

      return {
        days,
        cards: await serializeCards(result.cards, { access }),
        hasMore: result.hasMore,
      };
    },
  },
  {
    name: 'get_overdue_cards',
    title: 'Get overdue cards',
    description: 'Returns cards whose due date has passed, most overdue first.',
    inputSchema: {
      ...scopeSchema,
      limit: limitSchema,
      offset: offsetSchema,
    },
    annotations: READ_ONLY,
    async handler(ctx, args) {
      const access = await ctx.getAccess();

      const result = await queryCards({
        boardIds: getScopeBoardIds(access, args),
        assignedToUserId: args.scope === 'all' ? undefined : ctx.user.id,
        overdue: true,
        sort: 'dueDate',
        limit: args.limit,
        offset: args.offset,
      });

      return {
        cards: await serializeCards(result.cards, { access }),
        hasMore: result.hasMore,
        nextOffset: result.nextOffset,
      };
    },
  },
  {
    name: 'suggest_today_focus',
    title: 'Suggest today focus',
    description:
      'Ranks the cards the user should focus on today: overdue first (most overdue first), then due today, then due soon, then recently assigned cards without a due date. Each card includes the reason it was picked.',
    inputSchema: {
      timezone: timezoneSchema,
      limit: z.number().int().min(1).max(50).optional().describe('Number of cards (default 10)'),
    },
    annotations: READ_ONLY,
    async handler(ctx, { timezone, limit }) {
      const access = await ctx.getAccess();
      const tz = resolveTimezone(timezone);
      const { now, local, startOfTomorrow } = getDayBoundaries(tz);
      const soon = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

      const { cards } = await queryCards({
        boardIds: access.boardIds,
        assignedToUserId: ctx.user.id,
        sort: 'dueDate',
        limit: MAX_LIMIT,
      });

      const serialized = await serializeCards(cards, { access });

      const ranked = serialized
        .map((card) => {
          if (card.dueDate) {
            const dueDate = new Date(card.dueDate);
            const hours = Math.round((dueDate - now) / (60 * 60 * 1000));

            if (dueDate < now) {
              return { card, rank: 0, sortKey: dueDate.getTime(), reason: `Overdue by ${-hours}h` };
            }

            if (dueDate < startOfTomorrow) {
              return { card, rank: 1, sortKey: dueDate.getTime(), reason: 'Due today' };
            }

            if (dueDate < soon) {
              return { card, rank: 2, sortKey: dueDate.getTime(), reason: `Due in ${hours}h` };
            }

            return null;
          }

          return {
            card,
            rank: 3,
            sortKey: -new Date(card.createdAt).getTime(),
            reason: 'Assigned, no due date',
          };
        })
        .filter(Boolean);

      const focus = _.sortBy(ranked, ['rank', 'sortKey'])
        .slice(0, limit || 10)
        .map(({ card, reason }) => ({ reason, ...card }));

      return {
        today: `${local.weekday}, ${local.date}`,
        timezone: tz,
        focus,
      };
    },
  },
  {
    name: 'list_notifications',
    title: 'List notifications',
    description:
      'Returns the unread notifications of the signed-in user (comments, mentions, moves, reminders).',
    inputSchema: {},
    annotations: READ_ONLY,
    async handler(ctx) {
      const response = await api.get(ctx, '/notifications');
      const actionById = _.keyBy(response.included.actions, 'id');
      const cardById = _.keyBy(response.included.cards, 'id');
      const userById = _.keyBy(response.included.users, 'id');

      return {
        notifications: response.items.map((notification) => {
          const action = actionById[notification.actionId] || {};
          const card = cardById[notification.cardId];

          return {
            id: notification.id,
            type: action.type,
            by: userById[action.userId] ? userById[action.userId].name : null,
            card: card ? { id: card.id, name: card.name, url: getCardUrl(card.id) } : null,
            data: action.data,
            createdAt: toIso(notification.createdAt),
          };
        }),
      };
    },
  },
  {
    name: 'list_users',
    title: 'List users',
    description:
      'Lists people the signed-in user works with (members of a board, or everyone on accessible boards and project managers). Use it to resolve names like "assign this to Maria".',
    inputSchema: {
      boardId: id('Only members of this board').optional(),
      query: z.string().max(100).optional().describe('Filter by name, username or email'),
    },
    annotations: READ_ONLY,
    async handler(ctx, { boardId, query }) {
      const access = await ctx.getAccess();

      let userIds;
      if (boardId) {
        assertBoard(access, boardId);
        userIds = await sails.helpers.boards.getMemberUserIds(boardId);
      } else {
        const boardMemberships =
          access.boardIds.length > 0
            ? await sails.helpers.boards.getBoardMemberships(access.boardIds)
            : [];
        const projectManagers =
          access.projects.length > 0
            ? await sails.helpers.projects.getProjectManagers(
                sails.helpers.utils.mapRecords(access.projects),
              )
            : [];

        userIds = _.uniq([
          ...sails.helpers.utils.mapRecords(boardMemberships, 'userId'),
          ...sails.helpers.utils.mapRecords(projectManagers, 'userId'),
        ]);
      }

      let users = userIds.length > 0 ? await sails.helpers.users.getMany(userIds) : [];
      users = users.filter((user) => !user.isSystem);

      if (query) {
        const needle = query.toLowerCase();
        users = users.filter((user) =>
          [user.name, user.username, user.email]
            .filter(Boolean)
            .some((value) => value.toLowerCase().includes(needle)),
        );
      }

      return {
        users: users.map(serializeUser),
      };
    },
  },
];
