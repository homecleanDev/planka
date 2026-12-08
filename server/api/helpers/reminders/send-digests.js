const { formatLocal, zonedLocalToUtc } = require('../../../utils/timezone');
const { escapeHtml } = require('../../../utils/html');

/**
 * Sends the daily digest email (overdue, due today, due this week) once per day per user, after
 * `REMINDER_DIGEST_HOUR` in `DEFAULT_TIMEZONE`. Users are claimed atomically through
 * `last_digest_sent_at`, so running several server instances is safe.
 */

const NOW_SQL = "timezone('utc', now())";
const OVERDUE_LOOKBACK_DAYS = 30;
const UPCOMING_DAYS = 7;
const MAX_ITEMS_PER_SECTION = 25;

const formatDueDate = (date, timezone) => {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);
  } catch (error) {
    return date.toISOString();
  }
};

const buildSection = (title, cards, timezone) => {
  if (cards.length === 0) {
    return '';
  }

  const items = cards
    .slice(0, MAX_ITEMS_PER_SECTION)
    .map(
      (card) =>
        `<li><a href="${sails.config.custom.baseUrl}/cards/${card.id}">${escapeHtml(card.name)}</a>` +
        ` <span style="color:#6b778c">- ${escapeHtml(card.boardName)}, due ${escapeHtml(
          formatDueDate(new Date(card.dueDate), timezone),
        )}</span></li>`,
    )
    .join('');

  const more =
    cards.length > MAX_ITEMS_PER_SECTION
      ? `<p style="color:#6b778c">and ${cards.length - MAX_ITEMS_PER_SECTION} more</p>`
      : '';

  return `<h3 style="margin:16px 0 4px">${escapeHtml(title)} (${cards.length})</h3><ul>${items}</ul>${more}`;
};

const getUserCards = async (userId, until) => {
  const { rows } = await sails.sendNativeQuery(
    `SELECT c.id, c.name, c.due_date, b.name AS board_name
     FROM card c
     JOIN card_membership cm ON cm.card_id = c.id AND cm.user_id = $1
     JOIN board_membership bm ON bm.board_id = c.board_id AND bm.user_id = $1
     JOIN board b ON b.id = c.board_id
     WHERE c.due_date IS NOT NULL
       AND c.due_date > ${NOW_SQL} - make_interval(days => $2)
       AND c.due_date <= $3
     ORDER BY c.due_date`,
    [userId, OVERDUE_LOOKBACK_DAYS, until],
  );

  return rows.map((row) => ({
    id: String(row.id),
    name: row.name,
    dueDate: row.due_date,
    boardName: row.board_name,
  }));
};

module.exports = {
  async fn() {
    if (!sails.hooks.smtp.isActive()) {
      return 0;
    }

    const { defaultTimezone: timezone, reminderDigestHour } = sails.config.custom;
    const now = new Date();
    const local = formatLocal(now, timezone);

    if (Number(local.dateTime.slice(11, 13)) < reminderDigestHour) {
      return 0;
    }

    const startOfToday = zonedLocalToUtc(local.date, timezone);
    const startOfTomorrow = zonedLocalToUtc(
      formatLocal(new Date(startOfToday.getTime() + 36 * 60 * 60 * 1000), timezone).date,
      timezone,
    );
    const until = new Date(now.getTime() + UPCOMING_DAYS * 24 * 60 * 60 * 1000);

    const { rows } = await sails.sendNativeQuery(
      `UPDATE user_account
       SET last_digest_sent_at = ${NOW_SQL}
       WHERE deleted_at IS NULL
         AND is_system = false
         AND COALESCE((reminder_settings->>'dailyDigest')::boolean, true)
         AND (last_digest_sent_at IS NULL OR last_digest_sent_at < $1)
       RETURNING id, email, name`,
      [startOfToday],
    );

    let sent = 0;

    // eslint-disable-next-line no-restricted-syntax
    for (const user of rows) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const cards = await getUserCards(String(user.id), until);

        const overdue = cards.filter((card) => new Date(card.dueDate) <= now);
        const today = cards.filter(
          (card) => new Date(card.dueDate) > now && new Date(card.dueDate) < startOfTomorrow,
        );
        const upcoming = cards.filter((card) => new Date(card.dueDate) >= startOfTomorrow);

        if (cards.length > 0) {
          const subjectParts = [];
          if (overdue.length > 0) subjectParts.push(`${overdue.length} overdue`);
          if (today.length > 0) subjectParts.push(`${today.length} due today`);
          if (upcoming.length > 0) subjectParts.push(`${upcoming.length} due this week`);

          // eslint-disable-next-line no-await-in-loop
          await sails.helpers.utils.sendEmail.with({
            to: user.email,
            subject: `Your Planka digest: ${subjectParts.join(', ')}`,
            html: [
              `<p>Good morning ${escapeHtml(user.name)}, here is what needs your attention:</p>`,
              buildSection('Overdue', overdue, timezone),
              buildSection('Due today', today, timezone),
              buildSection('Due this week', upcoming, timezone),
              '<p style="color:#6b778c;font-size:12px">You can turn off this digest in Planka under Settings &rarr; Preferences.</p>',
            ].join(''),
          });

          sent += 1;
        }
      } catch (error) {
        sails.log.warn(`Unable to send digest to user ${user.id}: ${error}`);
      }
    }

    return sent;
  },
};
