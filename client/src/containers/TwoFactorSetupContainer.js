import { bindActionCreators } from 'redux';
import { connect } from 'react-redux';

import selectors from '../selectors';
import entryActions from '../entry-actions';
import TwoFactorSetup from '../components/TwoFactorSetup';

const mapStateToProps = (state) => {
  const isInitializing = selectors.selectIsInitializing(state);
  const currentUser = selectors.selectCurrentUser(state);
  const accessToken = selectors.selectAccessToken(state);
  const { isEmailAvailable } = selectors.selectTwoFactorConfig(state);

  return {
    isInitializing,
    accessToken,
    user: currentUser || undefined,
    isEmailAvailable: !!isEmailAvailable,
  };
};

const mapDispatchToProps = (dispatch) =>
  bindActionCreators(
    {
      onUserUpdate: entryActions.handleUserUpdate,
    },
    dispatch,
  );

export default connect(mapStateToProps, mapDispatchToProps)(TwoFactorSetup);
