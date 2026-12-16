/**
 * Custom configuration
 * (sails.config.custom)
 *
 * One-off settings specific to your application.
 *
 * For more information on custom configuration, visit:
 * https://sailsjs.com/config/custom
 */

const path = require('path');
const sails = require('sails');

module.exports.custom = {
  /**
   *
   * Any other custom config this Sails app should use during development.
   *
   */

  baseUrl: process.env.BASE_URL,

  tokenExpiresIn: parseInt(process.env.TOKEN_EXPIRES_IN, 10) || 365,

  userAvatarsPath: path.join(sails.config.paths.public, 'user-avatars'),
  userAvatarsUrl: `${process.env.BASE_URL}/user-avatars`,

  projectBackgroundImagesPath: path.join(sails.config.paths.public, 'project-background-images'),
  projectBackgroundImagesUrl: `${process.env.BASE_URL}/project-background-images`,

  attachmentsPath: path.join(sails.config.appPath, 'private', 'attachments'),
  attachmentsUrl: `${process.env.BASE_URL}/attachments`,

  defaultAdminEmail:
    process.env.DEFAULT_ADMIN_EMAIL && process.env.DEFAULT_ADMIN_EMAIL.toLowerCase(),

  oidcIssuer: process.env.OIDC_ISSUER,
  oidcClientId: process.env.OIDC_CLIENT_ID,
  oidcClientSecret: process.env.OIDC_CLIENT_SECRET,
  oidcScopes: process.env.OIDC_SCOPES || 'openid email profile',
  oidcAdminRoles: process.env.OIDC_ADMIN_ROLES ? process.env.OIDC_ADMIN_ROLES.split(',') : [],
  oidcEmailAttribute: process.env.OIDC_EMAIL_ATTRIBUTE || 'email',
  oidcNameAttribute: process.env.OIDC_NAME_ATTRIBUTE || 'name',
  oidcUsernameAttribute: process.env.OIDC_USERNAME_ATTRIBUTE || 'preferred_username',
  oidcRolesAttribute: process.env.OIDC_ROLES_ATTRIBUTE || 'groups',
  oidcIgnoreUsername: process.env.OIDC_IGNORE_USERNAME === 'true',
  oidcIgnoreRoles: process.env.OIDC_IGNORE_ROLES === 'true',
  oidcEnforced: process.env.OIDC_ENFORCED === 'true',

  // TODO: move client base url to environment variable?
  oidcRedirectUri: `${
    sails.config.environment === 'production' ? process.env.BASE_URL : 'http://localhost:3000'
  }/oidc-callback`,

  smtpHost: process.env.SMTP_HOST,
  smtpPort: process.env.SMTP_PORT || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER,
  smtpPassword: process.env.SMTP_PASSWORD,
  smtpFrom: process.env.SMTP_FROM,

  mcpEnabled: process.env.MCP_ENABLED !== 'false',
  mcpRateLimitPerMinute: parseInt(process.env.MCP_RATE_LIMIT_PER_MIN, 10) || 120,
  // Where the web client is served (the OAuth consent page lives there)
  clientUrl:
    process.env.CLIENT_URL ||
    (sails.config.environment === 'production' ? process.env.BASE_URL : 'http://localhost:3000'),

  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'UTC',
  remindersEnabled: process.env.REMINDERS_ENABLED !== 'false',
  reminderDueSoonHours: parseInt(process.env.REMINDER_DUE_SOON_HOURS, 10) || 24,
  reminderDigestHour: Number.isNaN(parseInt(process.env.REMINDER_DIGEST_HOUR, 10))
    ? 8
    : parseInt(process.env.REMINDER_DIGEST_HOUR, 10),

  slackBotToken: process.env.SLACK_BOT_TOKEN,
  slackChannelId: process.env.SLACK_CHANNEL_ID,

  zohoMailApiBaseUrl: process.env.ZOHO_MAIL_API_BASE_URL || 'https://mail.zoho.com',
  zohoMailAccountId: process.env.ZOHO_MAIL_ACCOUNT_ID,
  zohoMailOAuthToken: process.env.ZOHO_MAIL_OAUTH_TOKEN,

  zohoOauthAccountsBaseUrl: process.env.ZOHO_OAUTH_ACCOUNTS_BASE_URL || 'https://accounts.zoho.com',
  zohoOauthClientId: process.env.ZOHO_OAUTH_CLIENT_ID,
  zohoOauthClientSecret: process.env.ZOHO_OAUTH_CLIENT_SECRET,
  zohoOauthRedirectUri:
    process.env.ZOHO_OAUTH_REDIRECT_URI || `${process.env.BASE_URL}/api/zoho/callback`,
  zohoOauthScope: process.env.ZOHO_OAUTH_SCOPE || 'ZohoMail.messages.READ,ZohoMail.accounts.READ',
};
