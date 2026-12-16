const { z } = require('zod');

const api = require('../api');
const { assertCard, assertScope } = require('../access');
const { getCardUrl, toIso } = require('../cards');

const POSITION_GAP = 65535;

const id = (description) =>
  z
    .string()
    .regex(/^[0-9]+$/, 'Must be a numeric Planka ID')
    .describe(description);

const dueDateSchema = z
  .string()
  .datetime({ offset: true })
  .nullable()
  .optional()
  .describe('ISO 8601 date-time with offset, e.g. "2026-12-08T17:00:00+08:00". null removes it.');

const positionSchema = z
  .enum(['top', 'bottom'])
  .optional()
  .describe('Where to put it in the list (default bottom)');

const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};

const DESTRUCTIVE = {
  ...WRITE,
  destructiveHint: true,
};

const getPosition = (items, where) => {
  const sorted = _.sortBy(items, 'position');

  if (where === 'top') {
    return sorted.length > 0 ? sorted[0].position / 2 : POSITION_GAP;
  }

  return (sorted.length > 0 ? _.last(sorted).position : 0) + POSITION_GAP;
};

const toUtcIso = (value) => (value ? new Date(value).toISOString() : value);

const summarizeCard = (card) => ({
  id: card.id,
  name: card.name,
  dueDate: toIso(card.dueDate),
  listId: card.listId,
  boardId: card.boardId,
  url: getCardUrl(card.id),
});

const withWrite = (tool) => ({
  ...tool,
  async handler(ctx, args) {
    assertScope(ctx, 'write');
    return tool.handler(ctx, args);
  },
});

module.exports = [
  {
    name: 'create_card',
    title: 'Create card',
    description:
      'Creates a card in a list (column). Optionally sets description, due date, labels and members. Smart Triage runs afterwards if the project has it enabled.',
    inputSchema: {
      listId: id('List (column) to create the card in'),
      name: z.string().min(1).max(1024).describe('Card title'),
      description: z.string().max(50000).optional().describe('Markdown description'),
      dueDate: dueDateSchema,
      labelIds: z.array(id('Label ID')).optional().describe('Labels of the same board'),
      memberUserIds: z.array(id('User ID')).optional().describe('Board members to assign'),
      position: positionSchema,
    },
    annotations: WRITE,
    async handler(ctx, args) {
      const listCards = await Card.find({ listId: args.listId }).select(['position']);

      const { item: card } = await api.post(ctx, `/lists/${args.listId}/cards`, {
        name: args.name,
        description: args.description || null,
        ...(args.dueDate && { dueDate: toUtcIso(args.dueDate) }),
        position: getPosition(listCards, args.position),
      });

      const warnings = [];

      // eslint-disable-next-line no-restricted-syntax
      for (const labelId of args.labelIds || []) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await api.post(ctx, `/cards/${card.id}/labels`, { labelId });
        } catch (error) {
          warnings.push(`Label ${labelId}: ${error.message}`);
        }
      }

      // eslint-disable-next-line no-restricted-syntax
      for (const userId of args.memberUserIds || []) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await api.post(ctx, `/cards/${card.id}/memberships`, { userId });
        } catch (error) {
          warnings.push(`Member ${userId}: ${error.message}`);
        }
      }

      return {
        card: summarizeCard(card),
        ...(warnings.length > 0 && { warnings }),
      };
    },
  },
  {
    name: 'update_card',
    title: 'Update card',
    description:
      'Updates a card: name, description, due date (null removes it) and/or custom field values (by field name).',
    inputSchema: {
      cardId: id('Card ID'),
      name: z.string().min(1).max(1024).optional(),
      description: z.string().max(50000).nullable().optional().describe('Markdown; null clears it'),
      dueDate: dueDateSchema,
      customFields: z
        .record(z.string(), z.string().nullable())
        .optional()
        .describe(
          'Custom field values by field name, e.g. {"Customer": "ACME"}. null clears a value.',
        ),
    },
    annotations: WRITE,
    async handler(ctx, args) {
      const access = await ctx.getAccess();
      const existing = await assertCard(access, args.cardId);

      const data = {};

      if (!_.isUndefined(args.name)) data.name = args.name;
      if (!_.isUndefined(args.description)) data.description = args.description;
      if (!_.isUndefined(args.dueDate)) data.dueDate = toUtcIso(args.dueDate);

      if (args.customFields) {
        const board = access.boardById[existing.boardId];
        const project = await Project.findOne(board.projectId);
        const definitions = (project && project.cardFields) || [];
        const current = _.keyBy(existing.cardFields || [], 'id');

        const unknown = Object.keys(args.customFields).filter(
          (name) => !definitions.some((field) => field.name === name),
        );

        if (unknown.length > 0) {
          throw new Error(
            `Unknown custom field(s): ${unknown.join(', ')}. Available: ${
              definitions.map((field) => field.name).join(', ') || 'none'
            }`,
          );
        }

        data.cardFields = definitions.map((field) => ({
          id: field.id,
          name: field.name,
          value: Object.prototype.hasOwnProperty.call(args.customFields, field.name)
            ? args.customFields[field.name]
            : (current[field.id] && current[field.id].value) || null,
        }));
      }

      if (_.isEmpty(data)) {
        throw new Error('Nothing to update');
      }

      const { item: card } = await api.patch(ctx, `/cards/${args.cardId}`, data);

      return {
        card: summarizeCard(card),
      };
    },
  },
  {
    name: 'move_card',
    title: 'Move card',
    description:
      'Moves a card to another list (column), possibly on another board of the same project.',
    inputSchema: {
      cardId: id('Card ID'),
      listId: id('Target list (column)'),
      position: positionSchema,
    },
    annotations: WRITE,
    async handler(ctx, args) {
      const access = await ctx.getAccess();
      const card = await assertCard(access, args.cardId);
      const list = await List.findOne(args.listId);

      if (!list || !access.boardById[list.boardId]) {
        throw new Error(`List ${args.listId} not found or not accessible`);
      }

      const listCards = await Card.find({
        listId: list.id,
        id: { '!=': card.id },
      }).select(['position']);

      const { item: moved } = await api.patch(ctx, `/cards/${card.id}`, {
        listId: list.id,
        ...(list.boardId !== card.boardId && { boardId: list.boardId }),
        position: getPosition(listCards, args.position),
      });

      return {
        card: {
          ...summarizeCard(moved),
          list: list.name,
        },
      };
    },
  },
  {
    name: 'duplicate_card',
    title: 'Duplicate card',
    description: 'Creates a copy of a card (with its labels, members and tasks) in the same list.',
    inputSchema: {
      cardId: id('Card ID'),
      name: z.string().min(1).max(1024).optional().describe('Name of the copy'),
    },
    annotations: WRITE,
    async handler(ctx, args) {
      const access = await ctx.getAccess();
      const card = await assertCard(access, args.cardId);

      const { item: copy } = await api.post(ctx, `/cards/${card.id}/duplicate`, {
        position: card.position + 1,
        ...(args.name && { name: args.name }),
      });

      return {
        card: summarizeCard(copy),
      };
    },
  },
  {
    name: 'delete_card',
    title: 'Delete card',
    description: 'Permanently deletes a card. Always confirm with the user before calling this.',
    inputSchema: {
      cardId: id('Card ID'),
    },
    annotations: DESTRUCTIVE,
    async handler(ctx, { cardId }) {
      const { item: card } = await api.delete(ctx, `/cards/${cardId}`);

      return {
        deleted: {
          id: card.id,
          name: card.name,
        },
      };
    },
  },
  {
    name: 'add_card_label',
    title: 'Add card label',
    description: 'Adds a board label to a card.',
    inputSchema: {
      cardId: id('Card ID'),
      labelId: id('Label ID (from get_board)'),
    },
    annotations: { ...WRITE, idempotentHint: true },
    async handler(ctx, { cardId, labelId }) {
      await api.post(ctx, `/cards/${cardId}/labels`, { labelId });
      return { ok: true };
    },
  },
  {
    name: 'remove_card_label',
    title: 'Remove card label',
    description: 'Removes a label from a card.',
    inputSchema: {
      cardId: id('Card ID'),
      labelId: id('Label ID'),
    },
    annotations: { ...WRITE, idempotentHint: true },
    async handler(ctx, { cardId, labelId }) {
      await api.delete(ctx, `/cards/${cardId}/labels/${labelId}`);
      return { ok: true };
    },
  },
  {
    name: 'add_card_member',
    title: 'Assign card member',
    description: 'Assigns a board member to a card.',
    inputSchema: {
      cardId: id('Card ID'),
      userId: id('User ID (from list_users or get_board)'),
    },
    annotations: { ...WRITE, idempotentHint: true },
    async handler(ctx, { cardId, userId }) {
      await api.post(ctx, `/cards/${cardId}/memberships`, { userId });
      return { ok: true };
    },
  },
  {
    name: 'remove_card_member',
    title: 'Unassign card member',
    description: 'Removes a member from a card.',
    inputSchema: {
      cardId: id('Card ID'),
      userId: id('User ID'),
    },
    annotations: { ...WRITE, idempotentHint: true },
    async handler(ctx, { cardId, userId }) {
      await api.delete(ctx, `/cards/${cardId}/memberships`, { userId });
      return { ok: true };
    },
  },
  {
    name: 'set_card_subscription',
    title: 'Subscribe to card',
    description:
      'Subscribes the signed-in user to (or unsubscribes from) notifications for a card.',
    inputSchema: {
      cardId: id('Card ID'),
      isSubscribed: z.boolean(),
    },
    annotations: { ...WRITE, idempotentHint: true },
    async handler(ctx, { cardId, isSubscribed }) {
      await api.patch(ctx, `/cards/${cardId}`, { isSubscribed });
      return { ok: true, isSubscribed };
    },
  },
  {
    name: 'add_comment',
    title: 'Add comment',
    description: 'Adds a comment to a card as the signed-in user. Mention people with [@username].',
    inputSchema: {
      cardId: id('Card ID'),
      text: z.string().min(1).max(50000).describe('Markdown text'),
    },
    annotations: WRITE,
    async handler(ctx, { cardId, text }) {
      const { item: action } = await api.post(ctx, `/cards/${cardId}/comment-actions`, { text });
      return {
        comment: {
          id: action.id,
          text: action.data.text,
          createdAt: toIso(action.createdAt),
        },
      };
    },
  },
  {
    name: 'update_comment',
    title: 'Update comment',
    description: 'Edits a comment. Users can only edit their own comments.',
    inputSchema: {
      commentId: id('Comment ID'),
      text: z.string().min(1).max(50000),
    },
    annotations: WRITE,
    async handler(ctx, { commentId, text }) {
      await api.patch(ctx, `/comment-actions/${commentId}`, { text });
      return { ok: true };
    },
  },
  {
    name: 'delete_comment',
    title: 'Delete comment',
    description: 'Deletes a comment. Users can only delete their own comments.',
    inputSchema: {
      commentId: id('Comment ID'),
    },
    annotations: DESTRUCTIVE,
    async handler(ctx, { commentId }) {
      await api.delete(ctx, `/comment-actions/${commentId}`);
      return { ok: true };
    },
  },
  {
    name: 'create_task',
    title: 'Create task',
    description: 'Adds a checklist item (task) to a card.',
    inputSchema: {
      cardId: id('Card ID'),
      name: z.string().min(1).max(1024),
      isCompleted: z.boolean().optional(),
    },
    annotations: WRITE,
    async handler(ctx, { cardId, name, isCompleted }) {
      const tasks = await Task.find({ cardId }).select(['position']);

      const { item: task } = await api.post(ctx, `/cards/${cardId}/tasks`, {
        name,
        isCompleted: !!isCompleted,
        position: getPosition(tasks, 'bottom'),
      });

      return {
        task: {
          id: task.id,
          name: task.name,
          isCompleted: task.isCompleted,
        },
      };
    },
  },
  {
    name: 'update_task',
    title: 'Update task',
    description: 'Renames a checklist item or marks it complete/incomplete.',
    inputSchema: {
      taskId: id('Task ID (from get_card)'),
      name: z.string().min(1).max(1024).optional(),
      isCompleted: z.boolean().optional(),
    },
    annotations: WRITE,
    async handler(ctx, { taskId, name, isCompleted }) {
      const { item: task } = await api.patch(ctx, `/tasks/${taskId}`, {
        ...(!_.isUndefined(name) && { name }),
        ...(!_.isUndefined(isCompleted) && { isCompleted }),
      });

      return {
        task: {
          id: task.id,
          name: task.name,
          isCompleted: task.isCompleted,
        },
      };
    },
  },
  {
    name: 'delete_task',
    title: 'Delete task',
    description: 'Deletes a checklist item.',
    inputSchema: {
      taskId: id('Task ID'),
    },
    annotations: DESTRUCTIVE,
    async handler(ctx, { taskId }) {
      await api.delete(ctx, `/tasks/${taskId}`);
      return { ok: true };
    },
  },
  {
    name: 'create_label',
    title: 'Create label',
    description: 'Creates a label on a board (board editors).',
    inputSchema: {
      boardId: id('Board ID'),
      name: z.string().min(1).max(128),
      color: z.enum(Label.COLORS).describe('Label color'),
    },
    annotations: WRITE,
    async handler(ctx, { boardId, name, color }) {
      const labels = await Label.find({ boardId }).select(['position']);

      const { item: label } = await api.post(ctx, `/boards/${boardId}/labels`, {
        name,
        color,
        position: getPosition(labels, 'bottom'),
      });

      return {
        label: _.pick(label, ['id', 'name', 'color']),
      };
    },
  },
  {
    name: 'update_label',
    title: 'Update label',
    description: 'Renames a label or changes its color.',
    inputSchema: {
      labelId: id('Label ID'),
      name: z.string().min(1).max(128).optional(),
      color: z.enum(Label.COLORS).optional(),
    },
    annotations: WRITE,
    async handler(ctx, { labelId, name, color }) {
      const { item: label } = await api.patch(ctx, `/labels/${labelId}`, {
        ...(name && { name }),
        ...(color && { color }),
      });

      return {
        label: _.pick(label, ['id', 'name', 'color']),
      };
    },
  },
  {
    name: 'create_list',
    title: 'Create list',
    description: 'Creates a list (column) on a board (board editors).',
    inputSchema: {
      boardId: id('Board ID'),
      name: z.string().min(1).max(128),
      position: z
        .enum(['first', 'last'])
        .optional()
        .describe('Where to put the column (default last)'),
    },
    annotations: WRITE,
    async handler(ctx, { boardId, name, position }) {
      const lists = await List.find({ boardId }).select(['position']);

      const { item: list } = await api.post(ctx, `/boards/${boardId}/lists`, {
        name,
        position: getPosition(lists, position === 'first' ? 'top' : 'bottom'),
      });

      return {
        list: _.pick(list, ['id', 'name']),
      };
    },
  },
  {
    name: 'update_list',
    title: 'Rename list',
    description: 'Renames a list (column).',
    inputSchema: {
      listId: id('List ID'),
      name: z.string().min(1).max(128),
    },
    annotations: WRITE,
    async handler(ctx, { listId, name }) {
      const { item: list } = await api.patch(ctx, `/lists/${listId}`, { name });

      return {
        list: _.pick(list, ['id', 'name']),
      };
    },
  },
  {
    name: 'mark_notifications_read',
    title: 'Mark notifications read',
    description: 'Marks notifications as read.',
    inputSchema: {
      notificationIds: z.array(id('Notification ID')).min(1).max(100),
    },
    annotations: { ...WRITE, idempotentHint: true },
    async handler(ctx, { notificationIds }) {
      await api.patch(ctx, `/notifications/${notificationIds.join(',')}`, { isRead: true });
      return { ok: true, count: notificationIds.length };
    },
  },
  {
    name: 'run_ai_triage',
    title: 'Run Smart Triage',
    description:
      "Asks Planka's Smart Triage to review a card again (sets a missing due date and labels). Only works if the project has an AI integration configured.",
    inputSchema: {
      cardId: id('Card ID'),
    },
    annotations: WRITE,
    async handler(ctx, { cardId }) {
      await api.post(ctx, `/cards/${cardId}/ai-triage`);
      return {
        ok: true,
        message: 'Smart Triage will review the card in a few seconds.',
      };
    },
  },
].map(withWrite);
