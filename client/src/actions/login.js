import ActionTypes from '../constants/ActionTypes';

const initializeLogin = (config) => ({
  type: ActionTypes.LOGIN_INITIALIZE,
  payload: {
    config,
  },
});

const authenticate = (data) => ({
  type: ActionTypes.AUTHENTICATE,
  payload: {
    data,
  },
});

authenticate.success = (accessToken) => ({
  type: ActionTypes.AUTHENTICATE__SUCCESS,
  payload: {
    accessToken,
  },
});

authenticate.failure = (error) => ({
  type: ActionTypes.AUTHENTICATE__FAILURE,
  payload: {
    error,
  },
});

const authenticateUsingOidc = () => ({
  type: ActionTypes.USING_OIDC_AUTHENTICATE,
  payload: {},
});

authenticateUsingOidc.success = (accessToken) => ({
  type: ActionTypes.USING_OIDC_AUTHENTICATE__SUCCESS,
  payload: {
    accessToken,
  },
});

authenticateUsingOidc.failure = (error) => ({
  type: ActionTypes.USING_OIDC_AUTHENTICATE__FAILURE,
  payload: {
    error,
  },
});

const clearAuthenticateError = () => ({
  type: ActionTypes.AUTHENTICATE_ERROR_CLEAR,
  payload: {},
});

const requireTwoFactorChallenge = (token, method) => ({
  type: ActionTypes.TWO_FACTOR_CHALLENGE_REQUIRE,
  payload: {
    token,
    method,
  },
});

const verifyTwoFactorChallenge = (code) => ({
  type: ActionTypes.TWO_FACTOR_CHALLENGE_VERIFY,
  payload: {
    code,
  },
});

verifyTwoFactorChallenge.failure = (error) => ({
  type: ActionTypes.TWO_FACTOR_CHALLENGE_VERIFY__FAILURE,
  payload: {
    error,
  },
});

const resendTwoFactorChallengeCode = () => ({
  type: ActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND,
  payload: {},
});

resendTwoFactorChallengeCode.success = () => ({
  type: ActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND__SUCCESS,
  payload: {},
});

resendTwoFactorChallengeCode.failure = (error) => ({
  type: ActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND__FAILURE,
  payload: {
    error,
  },
});

const cancelTwoFactorChallenge = () => ({
  type: ActionTypes.TWO_FACTOR_CHALLENGE_CANCEL,
  payload: {},
});

export default {
  initializeLogin,
  authenticate,
  authenticateUsingOidc,
  clearAuthenticateError,
  requireTwoFactorChallenge,
  verifyTwoFactorChallenge,
  resendTwoFactorChallengeCode,
  cancelTwoFactorChallenge,
};
