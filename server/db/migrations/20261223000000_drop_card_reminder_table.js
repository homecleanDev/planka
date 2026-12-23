// Per-card due-soon / overdue reminders were replaced by the daily digest email only
module.exports.up = (knex) => knex.schema.dropTableIfExists('card_reminder');

module.exports.down = (knex) =>
  knex.schema.createTable('card_reminder', (table) => {
    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('card_id').notNullable();
    table.bigInteger('user_id').notNullable();
    table.text('type').notNullable();
    table.timestamp('due_date_snapshot', true).notNullable();

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    table.unique(['card_id', 'user_id', 'type', 'due_date_snapshot']);
    table.index('card_id');
  });
