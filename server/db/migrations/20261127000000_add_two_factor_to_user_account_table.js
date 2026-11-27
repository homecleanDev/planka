module.exports.up = (knex) =>
  knex.schema.alterTable('user_account', (table) => {
    /* Columns */

    table.text('two_factor_method'); // 'email' | 'totp' | null
    table.text('two_factor_secret');
    table.text('two_factor_pending_secret');
    table.integer('two_factor_last_used_step');
    table.text('two_factor_code_hash');
    table.timestamp('two_factor_code_expires_at', { useTz: true });
    table.timestamp('two_factor_code_sent_at', { useTz: true });
    table.text('two_factor_challenge_id');
    table.integer('two_factor_failed_attempts').notNullable().defaultTo(0);
  });

module.exports.down = (knex) =>
  knex.schema.alterTable('user_account', (table) => {
    table.dropColumn('two_factor_method');
    table.dropColumn('two_factor_secret');
    table.dropColumn('two_factor_pending_secret');
    table.dropColumn('two_factor_last_used_step');
    table.dropColumn('two_factor_code_hash');
    table.dropColumn('two_factor_code_expires_at');
    table.dropColumn('two_factor_code_sent_at');
    table.dropColumn('two_factor_challenge_id');
    table.dropColumn('two_factor_failed_attempts');
  });
