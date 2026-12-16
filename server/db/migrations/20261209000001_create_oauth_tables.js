module.exports.up = async (knex) => {
  await knex.schema.createTable('oauth_client', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.text('client_id').notNullable();
    table.text('client_secret_encrypted');
    table.text('client_name');
    table.jsonb('metadata').notNullable();

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique('client_id');
  });

  await knex.schema.createTable('oauth_authorization_code', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.text('code_hash').notNullable();
    table.text('client_id').notNullable();
    table.bigInteger('user_id').notNullable();
    table.text('code_challenge').notNullable();
    table.text('redirect_uri').notNullable();
    table.jsonb('scopes').notNullable();
    table.text('resource');
    table.timestamp('expires_at', true).notNullable();

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique('code_hash');
    table.index('user_id');
  });

  await knex.schema.createTable('oauth_grant', (table) => {
    /* Columns */

    table.bigInteger('id').primary().defaultTo(knex.raw('next_id()'));

    table.text('client_id').notNullable();
    table.bigInteger('user_id').notNullable();
    table.jsonb('scopes').notNullable();
    table.text('resource');
    table.text('access_token_hash').notNullable();
    table.timestamp('access_token_expires_at', true).notNullable();
    table.text('refresh_token_hash').notNullable();
    table.timestamp('refresh_token_expires_at', true).notNullable();
    table.timestamp('last_used_at', true);

    table.timestamp('created_at', true);
    table.timestamp('updated_at', true);

    /* Indexes */

    table.unique('access_token_hash');
    table.unique('refresh_token_hash');
    table.index('user_id');
    table.index('client_id');
  });
};

module.exports.down = async (knex) => {
  await knex.schema.dropTable('oauth_grant');
  await knex.schema.dropTable('oauth_authorization_code');
  await knex.schema.dropTable('oauth_client');
};
