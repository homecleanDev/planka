import React, { useCallback, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { Button, Form, Header, Icon, Loader, Message, Segment } from 'semantic-ui-react';
import { Input } from '../../lib/custom-ui';

import api from '../../api';
import Paths from '../../constants/Paths';
import {
  clearTwoFactorSetupSkip,
  skipTwoFactorSetupForToday,
} from '../../utils/two-factor-reminder';

import styles from './TwoFactorSetup.module.scss';

const Methods = {
  TOTP: 'totp',
  EMAIL: 'email',
};

const ERROR_MESSAGES = {
  'Invalid two-factor code': 'common.invalidTwoFactorCode',
  'Invalid current password': 'common.invalidCurrentPassword',
  'Email is not configured': 'common.emailNotConfigured',
  'Please wait before requesting a new code': 'common.waitBeforeRequestingNewCode',
  'Two-factor setup not started': 'common.setupExpiredStartAgain',
};

const getErrorMessage = (error) =>
  (error && ERROR_MESSAGES[error.message]) || 'common.unknownError';

const TwoFactorSetup = React.memo(
  ({ isInitializing, user, accessToken, isEmailAvailable, onUserUpdate }) => {
    const [t] = useTranslation();
    const navigate = useNavigate();

    const [method, setMethod] = useState(null); // method currently being set up
    const [totpSetup, setTotpSetup] = useState(null); // { secret, otpauthUrl }
    const [emailSentTo, setEmailSentTo] = useState(null);
    const [code, setCode] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const [error, setError] = useState(null);
    const [isStarting, setIsStarting] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isDone, setIsDone] = useState(false);

    const headers = useMemo(
      () => ({
        Authorization: `Bearer ${accessToken}`,
      }),
      [accessToken],
    );

    const isEnabled = !!(user && user.twoFactorMethod);
    const requiresPassword = isEnabled && !!user && !user.isLocked;

    const resetSetup = useCallback(() => {
      setMethod(null);
      setTotpSetup(null);
      setEmailSentTo(null);
      setCode('');
    }, []);

    const startTotp = useCallback(async () => {
      setError(null);
      setIsStarting(true);

      try {
        const { item } = await api.setupCurrentUserTotp(headers);

        setTotpSetup(item);
        setMethod(Methods.TOTP);
        setCode('');
      } catch (e) {
        setError(e);
      } finally {
        setIsStarting(false);
      }
    }, [headers]);

    const sendEmailCode = useCallback(async () => {
      setError(null);
      setIsStarting(true);

      try {
        const { item } = await api.sendCurrentUserTwoFactorSetupEmailCode(headers);

        setEmailSentTo(item.email);
        setMethod(Methods.EMAIL);
      } catch (e) {
        setError(e);
      } finally {
        setIsStarting(false);
      }
    }, [headers]);

    const handleCodeChange = useCallback((_, { value }) => {
      setCode(value.replace(/\D/g, '').slice(0, 6));
    }, []);

    const handleCurrentPasswordChange = useCallback((_, { value }) => {
      setCurrentPassword(value);
    }, []);

    const handleSubmit = useCallback(async () => {
      if (code.length !== 6 || (requiresPassword && !currentPassword)) {
        return;
      }

      setError(null);
      setIsSubmitting(true);

      try {
        const { item } = await api.enableCurrentUserTwoFactor(
          {
            method,
            code,
            ...(requiresPassword && {
              currentPassword,
            }),
          },
          headers,
        );

        onUserUpdate(item);
        clearTwoFactorSetupSkip(item.id);
        resetSetup();
        setCurrentPassword('');
        setIsDone(true);
      } catch (e) {
        setError(e);
        setCode('');

        if (e && e.message === 'Two-factor setup not started') {
          resetSetup();
        }
      } finally {
        setIsSubmitting(false);
      }
    }, [
      method,
      code,
      currentPassword,
      requiresPassword,
      headers,
      onUserUpdate,
      resetSetup,
    ]);

    const handleLaterClick = useCallback(() => {
      skipTwoFactorSetupForToday(user.id);
      navigate(Paths.ROOT);
    }, [user, navigate]);

    const handleContinueClick = useCallback(() => {
      navigate(Paths.ROOT);
    }, [navigate]);

    if (isInitializing || !user) {
      return <Loader active size="massive" />;
    }

    const methodLabel =
      user.twoFactorMethod === Methods.TOTP ? t('common.authenticatorApp') : t('common.emailVerification');

    return (
      <div className={styles.wrapper}>
        <Segment className={styles.card}>
          <Header as="h2" className={styles.title}>
            <Icon name="shield alternate" />
            <Header.Content>
              {t('common.twoFactorAuthentication', {
                context: 'title',
              })}
            </Header.Content>
          </Header>

          {isDone && (
            <Message positive icon="check circle" content={t('common.twoFactorSetUpSuccessfully')} />
          )}

          {!isDone && !isEnabled && <Message info content={t('common.twoFactorRequired')} />}

          {!isDone && isEnabled && (
            <Message
              positive
              icon="check circle"
              content={t('common.twoFactorEnabledWith', {
                method: methodLabel,
              })}
            />
          )}

          {error && (
            <Message
              negative
              content={t(getErrorMessage(error))}
              onDismiss={() => setError(null)}
            />
          )}

          {!isDone && !method && (
            <>
              <p className={styles.text}>{t('common.twoFactorChooseMethod')}</p>
              <div className={styles.methods}>
                <button
                  type="button"
                  className={styles.method}
                  disabled={isStarting}
                  onClick={startTotp}
                >
                  <Icon name="mobile alternate" size="big" />
                  <div>
                    <div className={styles.methodTitle}>
                      {t('common.authenticatorApp')}
                      {user.twoFactorMethod === Methods.TOTP && (
                        <Icon name="check" color="green" className={styles.methodCheck} />
                      )}
                    </div>
                    <div className={styles.methodDescription}>
                      {t('common.authenticatorAppDescription')}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  className={styles.method}
                  disabled={isStarting || !isEmailAvailable}
                  title={isEmailAvailable ? undefined : t('common.emailNotConfigured')}
                  onClick={sendEmailCode}
                >
                  <Icon name="mail outline" size="big" />
                  <div>
                    <div className={styles.methodTitle}>
                      {t('common.emailVerification')}
                      {user.twoFactorMethod === Methods.EMAIL && (
                        <Icon name="check" color="green" className={styles.methodCheck} />
                      )}
                    </div>
                    <div className={styles.methodDescription}>
                      {isEmailAvailable
                        ? t('common.emailVerificationDescription')
                        : t('common.emailNotConfigured')}
                    </div>
                  </div>
                </button>
              </div>
              {isStarting && <Loader active inline="centered" />}
            </>
          )}

          {!isDone && method && (
            <Form onSubmit={handleSubmit}>
              {method === Methods.TOTP && totpSetup && (
                <>
                  <p className={styles.text}>{t('common.scanQrCodeWithAuthenticatorApp')}</p>
                  <div className={styles.qrCode}>
                    <QRCodeSVG value={totpSetup.otpauthUrl} size={192} includeMargin />
                  </div>
                  <p className={styles.hint}>{t('common.cantScanEnterKeyManually')}</p>
                  <code className={styles.secret}>
                    {totpSetup.secret.match(/.{1,4}/g).join(' ')}
                  </code>
                </>
              )}
              {method === Methods.EMAIL && (
                <p className={styles.text}>
                  {t('common.codeSentTo', {
                    email: emailSentTo,
                  })}
                </p>
              )}
              <div className={styles.field}>
                <div className={styles.label}>{t('common.enterCodeToFinishSetup')}</div>
                <Input
                  fluid
                  autoFocus
                  name="code"
                  value={code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  readOnly={isSubmitting}
                  onChange={handleCodeChange}
                />
              </div>
              {requiresPassword && (
                <div className={styles.field}>
                  <div className={styles.label}>{t('common.twoFactorChangeRequiresPassword')}</div>
                  <Input.Password
                    fluid
                    name="currentPassword"
                    value={currentPassword}
                    readOnly={isSubmitting}
                    onChange={handleCurrentPasswordChange}
                  />
                </div>
              )}
              <div className={styles.actions}>
                <Button type="button" basic disabled={isSubmitting} onClick={resetSetup}>
                  {t('action.back')}
                </Button>
                {method === Methods.EMAIL && (
                  <Button
                    type="button"
                    basic
                    loading={isStarting}
                    disabled={isSubmitting || isStarting}
                    onClick={sendEmailCode}
                  >
                    {t('action.resendCode')}
                  </Button>
                )}
                <Button
                  primary
                  type="submit"
                  floated="right"
                  loading={isSubmitting}
                  disabled={
                    isSubmitting || code.length !== 6 || (requiresPassword && !currentPassword)
                  }
                >
                  {t('action.verifyAndEnable')}
                </Button>
              </div>
            </Form>
          )}

          {!method && (
            <div className={styles.footer}>
              {isEnabled || isDone ? (
                <Button primary fluid onClick={handleContinueClick}>
                  {t('action.continueToPlanka')}
                </Button>
              ) : (
                <Button basic fluid onClick={handleLaterClick}>
                  {t('action.setUpLater')}
                </Button>
              )}
            </div>
          )}
        </Segment>
      </div>
    );
  },
);

TwoFactorSetup.propTypes = {
  isInitializing: PropTypes.bool.isRequired,
  user: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  accessToken: PropTypes.string,
  isEmailAvailable: PropTypes.bool.isRequired,
  onUserUpdate: PropTypes.func.isRequired,
};

TwoFactorSetup.defaultProps = {
  user: undefined,
  accessToken: undefined,
};

export default TwoFactorSetup;
