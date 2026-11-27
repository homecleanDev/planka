export const selectIsInitializing = ({ root: { isInitializing } }) => isInitializing;

export const selectConfig = ({ root: { config } }) => config;

export const selectOidcConfig = (state) => selectConfig(state).oidc;

export const selectTwoFactorConfig = (state) => (selectConfig(state) || {}).twoFactor || {};

export default {
  selectIsInitializing,
  selectConfig,
  selectOidcConfig,
  selectTwoFactorConfig,
};
