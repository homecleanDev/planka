import { LOCATION_CHANGE_HANDLE } from '../../lib/redux-router';

import ActionTypes from '../../constants/ActionTypes';
import Paths from '../../constants/Paths';

const initialState = {
  data: {
    emailOrUsername: '',
    password: '',
  },
  isSubmitting: false,
  isSubmittingUsingOidc: false,
  error: null,
  twoFactor: null, // { token, method } while waiting for the second factor
  isTwoFactorSubmitting: false,
  isTwoFactorCodeResending: false,
  isTwoFactorCodeResent: false,
};

// eslint-disable-next-line default-param-last
export default (state = initialState, { type, payload }) => {
  switch (type) {
    case LOCATION_CHANGE_HANDLE:
      if (payload.location.pathname === Paths.OIDC_CALLBACK) {
        return {
          ...state,
          isSubmittingUsingOidc: true,
        };
      }

      return state;
    case ActionTypes.AUTHENTICATE:
      return {
        ...state,
        data: {
          ...state.data,
          ...payload.data,
        },
        isSubmitting: true,
      };
    case ActionTypes.AUTHENTICATE__SUCCESS:
    case ActionTypes.USING_OIDC_AUTHENTICATE__SUCCESS:
      return initialState;
    case ActionTypes.AUTHENTICATE__FAILURE:
      return {
        ...state,
        isSubmitting: false,
        error: payload.error,
      };
    case ActionTypes.USING_OIDC_AUTHENTICATE__FAILURE:
      return {
        ...state,
        isSubmittingUsingOidc: false,
        error: payload.error,
      };
    case ActionTypes.TWO_FACTOR_CHALLENGE_REQUIRE:
      return {
        ...state,
        isSubmitting: false,
        isSubmittingUsingOidc: false,
        error: null,
        twoFactor: payload,
        isTwoFactorSubmitting: false,
        isTwoFactorCodeResent: false,
      };
    case ActionTypes.TWO_FACTOR_CHALLENGE_VERIFY:
      return {
        ...state,
        error: null,
        isTwoFactorSubmitting: true,
      };
    case ActionTypes.TWO_FACTOR_CHALLENGE_VERIFY__FAILURE:
      if (payload.error && payload.error.message === 'Invalid two-factor token') {
        // Challenge expired or too many attempts: start over with the password
        return {
          ...state,
          error: payload.error,
          twoFactor: null,
          isTwoFactorSubmitting: false,
          data: {
            ...state.data,
            password: '',
          },
        };
      }

      return {
        ...state,
        error: payload.error,
        isTwoFactorSubmitting: false,
      };
    case ActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND:
      return {
        ...state,
        error: null,
        isTwoFactorCodeResending: true,
        isTwoFactorCodeResent: false,
      };
    case ActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND__SUCCESS:
      return {
        ...state,
        isTwoFactorCodeResending: false,
        isTwoFactorCodeResent: true,
      };
    case ActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND__FAILURE:
      return {
        ...state,
        error: payload.error,
        isTwoFactorCodeResending: false,
      };
    case ActionTypes.TWO_FACTOR_CHALLENGE_CANCEL:
      return {
        ...state,
        error: null,
        twoFactor: null,
        isTwoFactorSubmitting: false,
        isTwoFactorCodeResent: false,
        data: {
          ...state.data,
          password: '',
        },
      };
    case ActionTypes.AUTHENTICATE_ERROR_CLEAR:
      return {
        ...state,
        error: null,
      };
    default:
      return state;
  }
};
