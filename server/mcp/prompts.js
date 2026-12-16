const { z } = require('zod');

const message = (text) => ({
  messages: [
    {
      role: 'user',
      content: {
        type: 'text',
        text,
      },
    },
  ],
});

module.exports = [
  {
    name: 'daily_planning',
    title: 'Plan my day',
    description: 'Builds a prioritized plan for today from your Planka cards.',
    argsSchema: {
      timezone: z.string().optional().describe('IANA timezone, e.g. Asia/Manila'),
    },
    handler: ({ timezone }) =>
      message(
        `Use the Planka tools to plan my day${timezone ? ` (timezone ${timezone})` : ''}. ` +
          'Call suggest_today_focus and get_my_work, then give me a short prioritized list: what is overdue, what is due today, and what to start next. ' +
          'Mention card names with their links and keep it concise.',
      ),
  },
  {
    name: 'weekly_review',
    title: 'Weekly review',
    description: 'Summarizes overdue work and upcoming deadlines for the week.',
    argsSchema: {
      projectId: z.string().optional().describe('Limit to one project'),
    },
    handler: ({ projectId }) =>
      message(
        'Use the Planka tools to prepare my weekly review' +
          `${projectId ? ` for project ${projectId}` : ''}. ` +
          'Call get_overdue_cards and get_upcoming_deadlines (days: 7, scope: "all"), then summarize risks, overdue items by owner, and what is due this week.',
      ),
  },
];
