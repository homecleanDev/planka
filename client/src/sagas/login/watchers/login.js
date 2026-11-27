import { all, takeEvery } from 'redux-saga/effects';

import services from '../services';
import EntryActionTypes from '../../../constants/EntryActionTypes';

export default function* loginWatchers() {
  yield all([
    takeEvery(EntryActionTypes.AUTHENTICATE, ({ payload: { data } }) =>
      services.authenticate(data),
    ),
    takeEvery(EntryActionTypes.USING_OIDC_AUTHENTICATE, () => services.authenticateUsingOidc()),
    takeEvery(EntryActionTypes.TWO_FACTOR_CHALLENGE_VERIFY, ({ payload: { code } }) =>
      services.verifyTwoFactorChallenge(code),
    ),
    takeEvery(EntryActionTypes.TWO_FACTOR_CHALLENGE_CODE_RESEND, () =>
      services.resendTwoFactorChallengeCode(),
    ),
    takeEvery(EntryActionTypes.TWO_FACTOR_CHALLENGE_CANCEL, () =>
      services.cancelTwoFactorChallenge(),
    ),
    takeEvery(EntryActionTypes.AUTHENTICATE_ERROR_CLEAR, () => services.clearAuthenticateError()),
  ]);
}
