import { connect } from 'react-redux';

import selectors from '../selectors';
import OAuthConsent from '../components/OAuthConsent';

const mapStateToProps = (state) => {
  const isInitializing = selectors.selectIsInitializing(state);
  const currentUser = selectors.selectCurrentUser(state);
  const accessToken = selectors.selectAccessToken(state);

  return {
    isInitializing,
    accessToken,
    user: currentUser || undefined,
  };
};

export default connect(mapStateToProps)(OAuthConsent);
