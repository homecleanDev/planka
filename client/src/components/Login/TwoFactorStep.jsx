import React, { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button, Form } from 'semantic-ui-react';
import { Input } from '../../lib/custom-ui';

import styles from './Login.module.scss';

const TwoFactorStep = React.memo(
  ({ method, isSubmitting, isCodeResending, isCodeResent, onVerify, onResend, onCancel }) => {
    const [t] = useTranslation();
    const [code, setCode] = useState('');
    const codeField = useRef(null);

    useEffect(() => {
      codeField.current.focus();
    }, []);

    useEffect(() => {
      if (!isSubmitting) {
        setCode('');
        codeField.current.focus();
      }
    }, [isSubmitting]);

    const handleCodeChange = useCallback((_, { value }) => {
      setCode(value.replace(/\D/g, '').slice(0, 6));
    }, []);

    const handleSubmit = useCallback(() => {
      if (code.length !== 6) {
        codeField.current.focus();
        return;
      }

      onVerify(code);
    }, [code, onVerify]);

    return (
      <Form size="large" onSubmit={handleSubmit}>
        <p className={styles.twoFactorHint}>
          {method === 'email'
            ? t('common.enterCodeSentToEmail')
            : t('common.enterCodeFromAuthenticatorApp')}
        </p>
        {isCodeResent && <p className={styles.twoFactorHint}>{t('common.codeResent')}</p>}
        <div className={styles.inputWrapper}>
          <div className={styles.inputLabel}>{t('common.verificationCode')}</div>
          <Input
            fluid
            ref={codeField}
            name="code"
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            readOnly={isSubmitting}
            className={styles.input}
            onChange={handleCodeChange}
          />
        </div>
        <Form.Button
          primary
          size="large"
          icon="right arrow"
          labelPosition="right"
          content={t('action.verify')}
          floated="right"
          loading={isSubmitting}
          disabled={isSubmitting || code.length !== 6}
        />
        <Button type="button" basic disabled={isSubmitting} onClick={onCancel}>
          {t('action.backToLogin')}
        </Button>
        {method === 'email' && (
          <Button
            type="button"
            basic
            loading={isCodeResending}
            disabled={isSubmitting || isCodeResending}
            onClick={onResend}
          >
            {t('action.resendCode')}
          </Button>
        )}
      </Form>
    );
  },
);

TwoFactorStep.propTypes = {
  method: PropTypes.oneOf(['email', 'totp']).isRequired,
  isSubmitting: PropTypes.bool.isRequired,
  isCodeResending: PropTypes.bool.isRequired,
  isCodeResent: PropTypes.bool.isRequired,
  onVerify: PropTypes.func.isRequired,
  onResend: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default TwoFactorStep;
