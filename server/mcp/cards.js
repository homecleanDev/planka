/**
 * Card queries across all boards a user can access, and compact serialization for MCP output.
 */

const { formatLocal, zonedLocalToUtc } = require('../utils/timezone');

const NOW_SQL = "timezone('utc', now())";
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const DESCRIPTION_PREVIEW_LENGTH = 280;

const clampLimit = (limit) => Math.min(Math.max(Number(limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);

const getCardUrl = (cardId) => `${sails.config.custom.clientUrl}/cards/${cardId}`;
const getBoardUrl = (boardId) => `${sails.config.custom.clientUrl}/boards/${boardId}`;

const toIso = (value) => (value ? new Date(value).toISOString() : null);

const truncate = (text, length) => {
  if (!text) {
    return null;
  }

  return text.length > length ? `${text.slice(0, length)}…` : text;
};

/**
 * Builds and runs a SQL query for cards. All filters are optional; results are always limited
 * to `boardIds` (the caller's accessible boards).
 */
const queryCards = async ({
  boardIds,
  listId,
  labelIds,
  memberUserIds,
  assignedToUserId,
  dueBefore,
  dueAfter,
  overdue,
  hasDueDate,
  query,
  createdAfter,
  sort = 'dueDate',
  limit,
  offset = 0,
}) => {
  if (!boardIds || boardIds.length === 0) {
    return { cards: [], hasMore: false };
  }

  const params = [];
  const param = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  const conditions = [`c.board_id = ANY(${param(boardIds)}::bigint[])`];

  if (listId) {
    conditions.push(`c.list_id = ${param(listId)}`);
  }

  if (labelIds && labelIds.length > 0) {
    conditions.push(
      `EXISTS (SELECT 1 FROM card_label cl WHERE cl.card_id = c.id AND cl.label_id = ANY(${param(
        labelIds,
      )}::bigint[]))`,
    );
  }

  if (memberUserIds && memberUserIds.length > 0) {
    conditions.push(
      `EXISTS (SELECT 1 FROM card_membership cm WHERE cm.card_id = c.id AND cm.user_id = ANY(${param(
        memberUserIds,
      )}::bigint[]))`,
    );
  }

  if (assignedToUserId) {
    conditions.push(
      `EXISTS (SELECT 1 FROM card_membership cm2 WHERE cm2.card_id = c.id AND cm2.user_id = ${param(
        assignedToUserId,
      )})`,
    );
  }

  if (dueBefore) {
    conditions.push(`c.due_date <= ${param(new Date(dueBefore))}`);
  }

  if (dueAfter) {
    conditions.push(`c.due_date >= ${param(new Date(dueAfter))}`);
  }

  if (overdue) {
    conditions.push(`c.due_date < ${NOW_SQL}`);
  }

  if (hasDueDate === true) {
    conditions.push('c.due_date IS NOT NULL');
  } else if (hasDueDate === false) {
    conditions.push('c.due_date IS NULL');
  }

  if (query) {
    const pattern = param(`%${query.replace(/[\\%_]/g, (match) => `\\${match}`)}%`);
    conditions.push(`(c.name ILIKE ${pattern} OR c.description ILIKE ${pattern})`);
  }

  if (createdAfter) {
    conditions.push(`c.created_at >= ${param(new Date(createdAfter))}`);
  }

  const orderBy =
    {
      dueDate: 'c.due_date ASC NULLS LAST, c.created_at DESC',
      createdAt: 'c.created_at DESC',
      updatedAt: 'COALESCE(c.updated_at, c.created_at) DESC',
      position: 'c.board_id, l.position, c.position',
    }[sort] || 'c.due_date ASC NULLS LAST';

  const finalLimit = clampLimit(limit);

  const { rows } = await sails.sendNativeQuery(
    `SELECT c.id, c.name, c.description, c.due_date, c.created_at, c.updated_at,
            c.board_id, c.list_id, l.name AS list_name, b.name AS board_name, b.project_id
     FROM card c
     JOIN list l ON l.id = c.list_id
     JOIN board b ON b.id = c.board_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY ${orderBy}
     LIMIT ${param(finalLimit + 1)} OFFSET ${param(Math.max(Number(offset) || 0, 0))}`,
    params,
  );

  const hasMore = rows.length > finalLimit;
  const cardRows = rows.slice(0, finalLimit);

  return {
    cards: cardRows.map((row) => ({
      id: String(row.id),
      name: row.name,
      description: row.description,
      dueDate: row.due_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      boardId: String(row.board_id),
      boardName: row.board_name,
      projectId: String(row.project_id),
      listId: String(row.list_id),
      listName: row.list_name,
    })),
    hasMore,
    nextOffset: hasMore ? (Number(offset) || 0) + finalLimit : null,
  };
};

/**
 * Adds labels and members to card rows and returns compact objects for MCP output.
 */
const serializeCards = async (cards, { access, withDescription = false } = {}) => {
  if (cards.length === 0) {
    return [];
  }

  const cardIds = cards.map((card) => card.id);

  const [cardLabels, cardMemberships] = await Promise.all([
    sails.helpers.cards.getCardLabels(cardIds),
    sails.helpers.cards.getCardMemberships(cardIds),
  ]);

  const labelIds = _.uniq(sails.helpers.utils.mapRecords(cardLabels, 'labelId'));
  const userIds = _.uniq(sails.helpers.utils.mapRecords(cardMemberships, 'userId'));

  const [labels, users] = await Promise.all([
    labelIds.length > 0 ? Label.find({ id: labelIds }) : [],
    userIds.length > 0 ? sails.helpers.users.getMany(userIds) : [],
  ]);

  const labelById = _.keyBy(labels, 'id');
  const userById = _.keyBy(users, 'id');
  const labelsByCardId = _.groupBy(cardLabels, 'cardId');
  const membershipsByCardId = _.groupBy(cardMemberships, 'cardId');
  const now = Date.now();

  return cards.map((card) => {
    const dueDate = toIso(card.dueDate);

    return {
      id: card.id,
      name: card.name,
      ...(withDescription
        ? { description: card.description || null }
        : { descriptionPreview: truncate(card.description, DESCRIPTION_PREVIEW_LENGTH) }),
      dueDate,
      isOverdue: !!dueDate && new Date(dueDate).getTime() < now,
      project:
        access && access.projectById[card.projectId]
          ? access.projectById[card.projectId].name
          : undefined,
      board: card.boardName,
      boardId: card.boardId,
      list: card.listName,
      listId: card.listId,
      labels: (labelsByCardId[card.id] || [])
        .map(({ labelId }) => labelById[labelId])
        .filter(Boolean)
        .map((label) => label.name || label.color),
      members: (membershipsByCardId[card.id] || [])
        .map(({ userId }) => userById[userId])
        .filter(Boolean)
        .map((user) => user.name),
      createdAt: toIso(card.createdAt),
      url: getCardUrl(card.id),
    };
  });
};

const getDayBoundaries = (timezone) => {
  const now = new Date();
  const local = formatLocal(now, timezone);
  const startOfToday = zonedLocalToUtc(local.date, timezone);
  const startOfTomorrow = zonedLocalToUtc(
    formatLocal(new Date(startOfToday.getTime() + 36 * 60 * 60 * 1000), timezone).date,
    timezone,
  );

  return {
    now,
    local,
    startOfToday,
    startOfTomorrow,
  };
};

module.exports = {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  queryCards,
  serializeCards,
  getCardUrl,
  getBoardUrl,
  getDayBoundaries,
  toIso,
};
