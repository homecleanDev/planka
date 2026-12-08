module.exports.up = async (knex) => {
  await knex.schema.createTable('card_reminder', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('card_id').notNullable();
    table.bigInteger('user_id').notNullable();
    table.text('type').notNullable(); // due_soon | overdue
    table.timestamp('due_date_snapshot', true).notNullable();

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique(['card_id', 'user_id', 'type', 'due_date_snapshot']);
    table.index('card_id');
  });

  await knex.schema.alterTable('user_account', (table) => {
    table.jsonb('reminder_settings');
    table.timestamp('last_digest_sent_at', true);
  });
};

module.exports.down = async (knex) => {
  await knex.schema.dropTable('card_reminder');

  await knex.schema.alterTable('user_account', (table) => {
    table.dropColumn('reminder_settings');
    table.dropColumn('last_digest_sent_at');
  });
};
