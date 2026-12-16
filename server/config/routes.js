/**
 * Route Mappings
 * (sails.config.routes)
 *
 * Your routes tell Sails what to do each time it receives a request.
 *
 * For more information on configuring custom routes, check out:
 * https://sailsjs.com/anatomy/config/routes-js
 */

module.exports.routes = {
  'GET /api/config': 'show-config',

  'POST /api/access-tokens': 'access-tokens/create',
  'POST /api/access-tokens/exchange-using-oidc': 'access-tokens/exchange-using-oidc',
  'POST /api/access-tokens/verify-two-factor': 'access-tokens/verify-two-factor',
  'POST /api/access-tokens/resend-two-factor-code': 'access-tokens/resend-two-factor-code',
  'DELETE /api/access-tokens/me': 'access-tokens/delete',
  'GET /api/zoho/connect': 'zoho/connect',
  'GET /api/zoho/callback': 'zoho/callback',

  'POST /hook/zoho/:token': 'hooks/zoho',
  'POST /hook/generic/:token': 'hooks/generic',

  'GET /api/users': 'users/index',
  'POST /api/users': 'users/create',
  'GET /api/users/:id': 'users/show',
  'PATCH /api/users/:id': 'users/update',
  'PATCH /api/users/:id/email': 'users/update-email',
  'PATCH /api/users/:id/password': 'users/update-password',
  'PATCH /api/users/:id/username': 'users/update-username',
  'POST /api/users/:id/impersonate': 'users/impersonate',
  'POST /api/users/:id/avatar': 'users/update-avatar',
  'DELETE /api/users/:id': 'users/delete',
  'POST /api/users/me/two-factor/totp': 'two-factor/setup-totp',
  'POST /api/users/me/two-factor/email': 'two-factor/send-setup-email-code',
  'POST /api/users/me/two-factor/enable': 'two-factor/enable',
  'DELETE /api/users/:id/two-factor': 'two-factor/reset',
  'DELETE /api/users/:id/api-access': 'users/revoke-api-access',

  'GET /api/users/me/personal-access-tokens': 'personal-access-tokens/index',
  'POST /api/users/me/personal-access-tokens': 'personal-access-tokens/create',
  'DELETE /api/personal-access-tokens/:id': 'personal-access-tokens/delete',

  'GET /api/users/me/oauth-grants': 'oauth-grants/index',
  'DELETE /api/users/me/oauth-grants/:clientId': 'oauth-grants/delete',

  'GET /api/oauth/consent': 'oauth/show-consent',
  'POST /api/oauth/consent': 'oauth/consent',

  'GET /api/groups': 'groups/index',
  'POST /api/groups': 'groups/create',

  'GET /api/projects': 'projects/index',
  'POST /api/projects': 'projects/create',
  'GET /api/projects/:id': 'projects/show',
  'GET /api/projects/:id/cards': 'projects/index-cards',
  'PATCH /api/projects/:id': 'projects/update',
  'POST /api/projects/:id/background-image': 'projects/update-background-image',
  'DELETE /api/projects/:id': 'projects/delete',

  'GET /api/projects/:projectId/ai-integration': 'ai-integration/show',
  'PUT /api/projects/:projectId/ai-integration': 'ai-integration/upsert',
  'DELETE /api/projects/:projectId/ai-integration': 'ai-integration/delete',
  'POST /api/projects/:projectId/ai-integration/test': 'ai-integration/test',

  'POST /api/projects/:projectId/managers': 'project-managers/create',
  'DELETE /api/project-managers/:id': 'project-managers/delete',

  'POST /api/projects/:projectId/boards': 'boards/create',
  'GET /api/boards/:id': 'boards/show',
  'PATCH /api/boards/:id': 'boards/update',
  'DELETE /api/boards/:id': 'boards/delete',

  'POST /api/boards/:boardId/memberships': 'board-memberships/create',
  'PATCH /api/board-memberships/:id': 'board-memberships/update',
  'DELETE /api/board-memberships/:id': 'board-memberships/delete',

  'POST /api/boards/:boardId/labels': 'labels/create',
  'PATCH /api/labels/:id': 'labels/update',
  'DELETE /api/labels/:id': 'labels/delete',

  'POST /api/boards/:boardId/lists': 'lists/create',
  'PATCH /api/lists/:id': 'lists/update',
  'POST /api/lists/:id/sort': 'lists/sort',
  'GET /api/lists/:id/cards': 'lists/index-cards',
  'DELETE /api/lists/:id': 'lists/delete',

  'POST /api/lists/:listId/cards': 'cards/create',
  'GET /api/cards/search': 'cards/search',
  'GET /api/cards/:id': 'cards/show',
  'PATCH /api/cards/:id': 'cards/update',
  'POST /api/cards/:id/duplicate': 'cards/duplicate',
  'DELETE /api/cards/:id': 'cards/delete',
  'POST /api/cards/:cardId/ai-triage': 'cards/ai-triage',
  'POST /api/cards/:cardId/memberships': 'card-memberships/create',
  'DELETE /api/cards/:cardId/memberships': 'card-memberships/delete',
  'POST /api/cards/:cardId/labels': 'card-labels/create',
  'DELETE /api/cards/:cardId/labels/:labelId': 'card-labels/delete',

  'POST /api/cards/:cardId/tasks': 'tasks/create',
  'PATCH /api/tasks/:id': 'tasks/update',
  'DELETE /api/tasks/:id': 'tasks/delete',

  'POST /api/cards/:cardId/attachments': 'attachments/create',
  'POST /api/cards/:cardId/attachments/upload-url': 'attachments/get-upload-url',
  'PATCH /api/attachments/:id': 'attachments/update',
  'DELETE /api/attachments/:id': 'attachments/delete',

  'GET /api/cards/:cardId/actions': 'actions/index',

  'POST /api/cards/:cardId/comment-actions': 'comment-actions/create',
  'PATCH /api/comment-actions/:id': 'comment-actions/update',
  'DELETE /api/comment-actions/:id': 'comment-actions/delete',

  'GET /api/notifications': 'notifications/index',
  'GET /api/notifications/:id': 'notifications/show',
  'PATCH /api/notifications/:ids': 'notifications/update',

  'GET /attachments/:id/download/:filename': {
    action: 'attachments/download',
    skipAssets: false,
  },

  'GET /attachments/:id/download/thumbnails/cover-256.:extension': {
    action: 'attachments/download-thumbnail',
    skipAssets: false,
  },

  'GET /*': {
    view: 'index',
    skipAssets: true,
  },
};
