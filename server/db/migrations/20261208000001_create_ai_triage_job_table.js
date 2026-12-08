module.exports.up = (knex) =>
  knex.schema.createTable('ai_triage_job', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.bigInteger('card_id').notNullable();
    table.bigInteger('project_id').notNullable();
    table.text('status').notNullable().defaultTo('pending'); // pending | running | done | skipped | failed
    table.text('trigger').notNullable().defaultTo('create'); // create | manual
    table.timestamp('run_after', true).notNullable();
    table.timestamp('started_at', true);
    table.integer('attempts').notNullable().defaultTo(0);
    table.text('last_error');
    table.jsonb('result');

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.index(['status', 'run_after']);
    table.index('card_id');
    table.index(['project_id', 'created_at']);
  });

module.exports.down = (knex) => knex.schema.dropTable('ai_triage_job');
