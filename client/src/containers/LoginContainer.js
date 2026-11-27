import { bindActionCreators } from 'redux';
import { connect } from 'react-redux';

import selectors from '../selectors';
import entryActions from '../entry-actions';
import Login from '../components/Login';

const mapStateToProps = (state) => {
  const oidcConfig = selectors.selectOidcConfig(state);

  const {
    ui: {
      authenticateForm: {
        data: defaultData,
        isSubmitting,
        isSubmittingUsingOidc,
        error,
        twoFactor,
        isTwoFactorSubmitting,
        isTwoFactorCodeResending,
        isTwoFactorCodeResent,
      },
    },
  } = state;

  return {
    defaultData,
    isSubmitting,
    isSubmittingUsingOidc,
    error,
    withOidc: !!oidcConfig,
    isOidcEnforced: !!oidcConfig && oidcConfig.isEnforced,
    twoFactor,
    isTwoFactorSubmitting,
    isTwoFactorCodeResending,
    isTwoFactorCodeResent,
  };
};

const mapDispatchToProps = (dispatch) =>
  bindActionCreators(
    {
      onAuthenticate: entryActions.authenticate,
      onAuthenticateUsingOidc: entryActions.authenticateUsingOidc,
      onTwoFactorVerify: entryActions.verifyTwoFactorChallenge,
      onTwoFactorCodeResend: entryActions.resendTwoFactorChallengeCode,
      onTwoFactorCancel: entryActions.cancelTwoFactorChallenge,
      onMessageDismiss: entryActions.clearAuthenticateError,
    },
    dispatch,
  );

export default connect(mapStateToProps, mapDispatchToProps)(Login);
