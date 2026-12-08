module.exports.up = (knex) =>
  knex.schema.createTable('project_ai_integration', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('project_id').notNullable();
    table.text('provider').notNullable(); // 'anthropic' | 'openai'
    table.text('model');
    table.text('api_key_encrypted');
    table.text('api_key_last_4');
    table.text('timezone').notNullable().defaultTo('UTC');
    table.boolean('is_smart_triage_enabled').notNullable().defaultTo(false);
    table.jsonb('triage_options');
    table.text('last_error');
    table.timestamp('last_error_at', true);
    table.bigInteger('created_by_user_id');

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique('project_id');
  });

module.exports.down = (knex) => knex.schema.dropTable('project_ai_integration');
