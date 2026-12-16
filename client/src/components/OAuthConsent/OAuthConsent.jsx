import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button, Header, Icon, List, Loader, Message, Segment } from 'semantic-ui-react';

import api from '../../api';

import styles from './OAuthConsent.module.scss';

const getRequestParam = () => new URLSearchParams(window.location.search).get('request');

const OAuthConsent = React.memo(({ isInitializing, user, accessToken }) => {
  const [t] = useTranslation();

  const [consent, setConsent] = useState(null);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const request = useMemo(getRequestParam, []);

  const headers = useMemo(
    () => ({
      Authorization: `Bearer ${accessToken}`,
    }),
    [accessToken],
  );

  useEffect(() => {
    if (isInitializing || !accessToken) {
      return;
    }

    if (!request) {
      setError(t('common.oauthRequestInvalid'));
      return;
    }

    api
      .getOauthConsent(request, headers)
      .then(({ item }) => setConsent(item))
      .catch(() => setError(t('common.oauthRequestInvalid')));
  }, [isInitializing, accessToken, request, headers, t]);

  const submit = useCallback(
    async (approve) => {
      setIsSubmitting(true);

      try {
        const { item } = await api.submitOauthConsent({ request, approve }, headers);
        window.location.href = item.redirectUrl;
      } catch {
        setError(t('common.oauthRequestInvalid'));
        setIsSubmitting(false);
      }
    },
    [request, headers, t],
  );

  const handleAllowClick = useCallback(() => submit(true), [submit]);
  const handleDenyClick = useCallback(() => submit(false), [submit]);

  if (isInitializing || (!consent && !error)) {
    return <Loader active size="big" />;
  }

  return (
    <div className={styles.wrapper}>
      <Segment className={styles.card}>
        <Header as="h2" className={styles.title}>
          <Icon name="plug" />
          <Header.Content>{t('common.connectAiAssistant')}</Header.Content>
        </Header>

        {error ? (
          <Message negative content={error} />
        ) : (
          <>
            <p className={styles.text}>
              {t('common.appWantsToAccessYourAccount', {
                app: consent.clientName,
              })}
            </p>
            <p className={styles.hint}>
              {t('common.signedInAs', {
                name: user ? user.name : '',
                email: user ? user.email : '',
              })}
            </p>

            <List className={styles.scopes}>
              {consent.scopes.includes('read') && (
                <List.Item>
                  <List.Icon name="eye" />
                  <List.Content>{t('common.oauthScopeRead')}</List.Content>
                </List.Item>
              )}
              {consent.scopes.includes('write') && (
                <List.Item>
                  <List.Icon name="pencil" />
                  <List.Content>{t('common.oauthScopeWrite')}</List.Content>
                </List.Item>
              )}
              <List.Item>
                <List.Icon name="lock" />
                <List.Content>{t('common.oauthOnlyWhatYouCanSee')}</List.Content>
              </List.Item>
            </List>

            <p className={styles.hint}>
              {t('common.oauthRedirectNotice', {
                host: consent.redirectHost,
              })}
            </p>

            <div className={styles.actions}>
              <Button
                primary
                loading={isSubmitting}
                disabled={isSubmitting}
                onClick={handleAllowClick}
              >
                {t('action.allow')}
              </Button>
              <Button disabled={isSubmitting} onClick={handleDenyClick}>
                {t('action.deny')}
              </Button>
            </div>
          </>
        )}
      </Segment>
    </div>
  );
});

OAuthConsent.propTypes = {
  isInitializing: PropTypes.bool.isRequired,
  user: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  accessToken: PropTypes.string,
};

OAuthConsent.defaultProps = {
  user: undefined,
  accessToken: undefined,
};

export default OAuthConsent;
