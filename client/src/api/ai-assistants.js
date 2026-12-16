import socket from './socket';

/* Actions */

const getPersonalAccessTokens = (headers) =>
  socket.get('/users/me/personal-access-tokens', undefined, headers);

const createPersonalAccessToken = (data, headers) =>
  socket.post('/users/me/personal-access-tokens', data, headers);

const deletePersonalAccessToken = (id, headers) =>
  socket.delete(`/personal-access-tokens/${id}`, undefined, headers);

const getOauthGrants = (headers) => socket.get('/users/me/oauth-grants', undefined, headers);

const deleteOauthGrant = (clientId, headers) =>
  socket.delete(`/users/me/oauth-grants/${encodeURIComponent(clientId)}`, undefined, headers);

const getOauthConsent = (request, headers) => socket.get('/oauth/consent', { request }, headers);

const submitOauthConsent = (data, headers) => socket.post('/oauth/consent', data, headers);

const revokeUserApiAccess = (userId, headers) =>
  socket.delete(`/users/${userId}/api-access`, undefined, headers);

export default {
  getPersonalAccessTokens,
  createPersonalAccessToken,
  deletePersonalAccessToken,
  getOauthGrants,
  deleteOauthGrant,
  getOauthConsent,
  submitOauthConsent,
  revokeUserApiAccess,
};
