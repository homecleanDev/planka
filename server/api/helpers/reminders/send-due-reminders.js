/**
 * Sends "due soon" and "overdue" reminders (in-app notification + email) to card members, or to
 * card subscribers when the card has no members. Each reminder is sent once per card, user, type
 * and due date: the unique index on `card_reminder` makes this safe across server instances.
 */

const NOW_SQL = "timezone('utc', now())";
const MAX_CARDS_PER_RUN = 500;
// Do not send "overdue" reminders for cards that were already late long before the scheduler ran
const OVERDUE_LOOKBACK_HOURS = 48;

// Model globals are not available when helpers are loaded, so resolve these lazily
const getSettingKey = (type) => (type === CardReminder.Types.OVERDUE ? 'overdue' : 'dueSoon');

const getActionType = (type) =>
  type === CardReminder.Types.OVERDUE ? Action.Types.OVERDUE_CARD : Action.Types.DUE_SOON_CARD;

const getRecipientUserIds = async (card) => {
  const cardMemberships = await CardMembership.find({
    cardId: card.id,
  });

  let userIds = sails.helpers.utils.mapRecords(cardMemberships, 'userId');

  if (userIds.length === 0) {
    const cardSubscriptions = await CardSubscription.find({
      cardId: card.id,
    });

    userIds = sails.helpers.utils.mapRecords(cardSubscriptions, 'userId');
  }

  if (userIds.length === 0) {
    return [];
  }

  // Only people who still have access to the board
  const boardMemberUserIds = await sails.helpers.boards.getMemberUserIds(card.boardId);
  return _.intersection(userIds, boardMemberUserIds);
};

const claimReminder = async (card, userId, type) => {
  const { rows } = await sails.sendNativeQuery(
    `INSERT INTO card_reminder (card_id, user_id, type, due_date_snapshot, created_at)
     VALUES ($1, $2, $3, $4, ${NOW_SQL})
     ON CONFLICT (card_id, user_id, type, due_date_snapshot) DO NOTHING
     RETURNING id`,
    [card.id, userId, type, card.dueDate],
  );

  return rows.length > 0;
};

const processCard = async (cardId, type, systemUser) => {
  const path = await sails.helpers.cards.getProjectPath(cardId).tolerate('pathNotFound');

  if (!path || !path.card.dueDate) {
    return 0;
  }

  const { card, board } = path;

  const recipientUserIds = await getRecipientUserIds(card);

  if (recipientUserIds.length === 0) {
    return 0;
  }

  const users = await sails.helpers.users.getMany(recipientUserIds);
  const settingKey = getSettingKey(type);

  const eligibleUsers = users.filter((user) => {
    if (user.isSystem) {
      return false;
    }

    const settings = user.reminderSettings || {};
    return settings[settingKey] !== false;
  });

  const notifyUserIds = [];

  // eslint-disable-next-line no-restricted-syntax
  for (const user of eligibleUsers) {
    // eslint-disable-next-line no-await-in-loop
    if (await claimReminder(card, user.id, type)) {
      notifyUserIds.push(user.id);
    }
  }

  if (notifyUserIds.length === 0) {
    return 0;
  }

  await sails.helpers.actions.createOne.with({
    board,
    values: {
      type: getActionType(type),
      data: {
        dueDate: new Date(card.dueDate).toISOString(),
      },
      card,
      user: systemUser,
    },
    notifyUserIds,
    withSubscriptions: false,
  });

  return notifyUserIds.length;
};

module.exports = {
  async fn() {
    const { reminderDueSoonHours } = sails.config.custom;

    const [{ rows: dueSoonRows }, { rows: overdueRows }] = await Promise.all([
      sails.sendNativeQuery(
        `SELECT id FROM card
         WHERE due_date > ${NOW_SQL} AND due_date <= ${NOW_SQL} + make_interval(hours => $1)
         ORDER BY due_date
         LIMIT $2`,
        [reminderDueSoonHours, MAX_CARDS_PER_RUN],
      ),
      sails.sendNativeQuery(
        `SELECT id FROM card
         WHERE due_date <= ${NOW_SQL} AND due_date > ${NOW_SQL} - make_interval(hours => $1)
         ORDER BY due_date
         LIMIT $2`,
        [OVERDUE_LOOKBACK_HOURS, MAX_CARDS_PER_RUN],
      ),
    ]);

    if (dueSoonRows.length === 0 && overdueRows.length === 0) {
      return 0;
    }

    const systemUser = await sails.helpers.users.getSystemUser();

    let total = 0;

    const work = [
      ...dueSoonRows.map(({ id }) => [String(id), CardReminder.Types.DUE_SOON]),
      ...overdueRows.map(({ id }) => [String(id), CardReminder.Types.OVERDUE]),
    ];

    // eslint-disable-next-line no-restricted-syntax
    for (const [cardId, type] of work) {
      try {
        // eslint-disable-next-line no-await-in-loop
        total += await processCard(cardId, type, systemUser);
      } catch (error) {
        sails.log.warn(`Unable to send ${type} reminder for card ${cardId}: ${error}`);
      }
    }

    return total;
  },
};
