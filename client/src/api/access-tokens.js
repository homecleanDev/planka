import http from './http';
import socket from './socket';

/* Actions */

const createAccessToken = (data, headers) => http.post('/access-tokens', data, headers);

const exchangeForAccessTokenUsingOidc = (data, headers) =>
  http.post('/access-tokens/exchange-using-oidc', data, headers);

const verifyTwoFactorAccessToken = (data, headers) =>
  http.post('/access-tokens/verify-two-factor', data, headers);

const resendTwoFactorCode = (data, headers) =>
  http.post('/access-tokens/resend-two-factor-code', data, headers);

const deleteCurrentAccessToken = (headers) =>
  socket.delete('/access-tokens/me', undefined, headers);

export default {
  createAccessToken,
  exchangeForAccessTokenUsingOidc,
  verifyTwoFactorAccessToken,
  resendTwoFactorCode,
  deleteCurrentAccessToken,
};
