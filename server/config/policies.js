/**
 * Policy Mappings
 * (sails.config.policies)
 *
 * Policies are simple functions which run **before** your actions.
 *
 * For more information on configuring policies, check out:
 * https://sailsjs.com/docs/concepts/policies
 */

module.exports.policies = {
  /**
   *
   * Default policy for all controllers and actions, unless overridden.
   * (`true` allows public access)
   *
   */

  '*': 'is-authenticated',

  'users/create': ['is-authenticated', 'is-admin'],
  'users/impersonate': ['is-authenticated', 'is-admin'],
  'users/delete': ['is-authenticated', 'is-admin'],
  'two-factor/reset': ['is-authenticated', 'is-admin'],
  'users/revoke-api-access': ['is-authenticated', 'is-admin'],
  'groups/index': ['is-authenticated', 'is-admin'],
  'groups/create': ['is-authenticated', 'is-admin'],

  'projects/create': ['is-authenticated', 'is-admin'],

  'show-config': true,
  'access-tokens/create': true,
  'access-tokens/exchange-using-oidc': true,
  'access-tokens/verify-two-factor': true,
  'access-tokens/resend-two-factor-code': true,
  'zoho/callback': true,
  'hooks/zoho': true,
  'hooks/generic': true,
};
