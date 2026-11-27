import EntryActionTypes from '../constants/EntryActionTypes';

const authenticate = (data) => ({
  type: EntryActionTypes.AUTHENTICATE,
  payload: {
    data,
  },
});

const authenticateUsingOidc = () => ({
  type: EntryActionTypes.USING_OIDC_AUTHENTICATE,
  payload: {},
});

const clearAuthenticateError = () => ({
  type: EntryActionTypes.AUTHENTICATE_ERROR_CLEAR,
  payload: {},
});

const verifyTwoFactorChallenge = (code) => ({
  type: EntryActionTypes.TWO_FACTOR_CHALLENGE_VERIFY,
  payload: {
    code,
  },
});

const resendTwoFactorChallengeCode = () => ({
  type: EntryActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND,
  payload: {},
});

const cancelTwoFactorChallenge = () => ({
  type: EntryActionTypes.TWO_FACTOR_CHALLENGE_CANCEL,
  payload: {},
});

export default {
  authenticate,
  authenticateUsingOidc,
  clearAuthenticateError,
  verifyTwoFactorChallenge,
  resendTwoFactorChallengeCode,
  cancelTwoFactorChallenge,
};
