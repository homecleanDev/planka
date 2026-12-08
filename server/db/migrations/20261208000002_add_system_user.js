const SYSTEM_USER_EMAIL = 'planka-ai@system.local';

module.exports.up = async (knex) => {
  await knex.schema.alterTable('user_account', (table) => {
    table.boolean('is_system').notNullable().defaultTo(false);
  });

  const existing = await knex('user_account').where('email', SYSTEM_USER_EMAIL).first();

  if (!existing) {
    await knex('user_account').insert({
      email: SYSTEM_USER_EMAIL,
      // No password: system users can never sign in (blocked in login, OIDC and the current-user hook)
      password: null,
      isAdmin: false,
      isSso: false,
      isSystem: true,
      name: 'Planka AI',
      username: 'planka_ai',
      subscribeToOwnCards: false,
      createdAt: new Date().toISOString(),
    });
  }
};

module.exports.down = async (knex) => {
  await knex('user_account').where('email', SYSTEM_USER_EMAIL).del();

  await knex.schema.alterTable('user_account', (table) => {
    table.dropColumn('is_system');
  });
};
