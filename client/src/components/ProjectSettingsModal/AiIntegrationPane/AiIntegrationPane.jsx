import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Dropdown,
  Form,
  Header,
  Input,
  Label,
  Loader,
  Message,
  Radio,
  Tab,
  TextArea,
} from 'semantic-ui-react';
import { usePopup } from '../../../lib/popup';

import api from '../../../api';
import { getAccessToken } from '../../../utils/access-token-storage';
import DeleteStep from '../../DeleteStep';

import styles from './AiIntegrationPane.module.scss';

const PROVIDER_OPTIONS = [
  {
    key: 'anthropic',
    value: 'anthropic',
    text: 'Anthropic (Claude)',
  },
  {
    key: 'openai',
    value: 'openai',
    text: 'OpenAI (ChatGPT)',
  },
];

const DEFAULT_TRIAGE_OPTIONS = {
  setDueDate: true,
  applyLabels: true,
  moveToList: false,
  postComment: true,
  instructions: '',
};

const JOB_STATUS_COLORS = {
  pending: 'grey',
  running: 'blue',
  done: 'green',
  skipped: 'yellow',
  failed: 'red',
};

const getBrowserTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const getTimezones = () => {
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      return Intl.supportedValuesOf('timeZone');
    }
  } catch {} // eslint-disable-line no-empty

  return ['UTC', getBrowserTimezone()];
};

const getHeaders = () => ({
  Authorization: `Bearer ${getAccessToken()}`,
});

const buildForm = (item) => ({
  provider: (item && item.provider) || 'anthropic',
  model: (item && item.model) || '',
  apiKey: '',
  timezone: (item && item.timezone) || getBrowserTimezone(),
  isSmartTriageEnabled: item ? item.isSmartTriageEnabled : false,
  triageOptions: {
    ...DEFAULT_TRIAGE_OPTIONS,
    ...((item && item.triageOptions) || {}),
  },
});

const AiIntegrationPane = React.memo(({ projectId }) => {
  const [t] = useTranslation();

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [item, setItem] = useState(null);
  const [models, setModels] = useState({});
  const [jobs, setJobs] = useState([]);
  const [form, setForm] = useState(() => buildForm(null));
  const [isReplacingKey, setIsReplacingKey] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [error, setError] = useState(null);
  const [savedAt, setSavedAt] = useState(null);

  const load = useCallback(async () => {
    try {
      const body = await api.getAiIntegration(projectId, getHeaders());

      setItem(body.item);
      setModels(body.included.models || {});
      setJobs(body.included.jobs || []);
      setForm(buildForm(body.item));
      setIsReplacingKey(false);
      setError(null);
    } catch (e) {
      setError(e.message || 'Unable to load AI integration');
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const timezoneOptions = useMemo(
    () =>
      [...new Set([form.timezone, ...getTimezones()])].map((timezone) => ({
        key: timezone,
        value: timezone,
        text: timezone,
      })),
    [form.timezone],
  );

  const modelOptions = useMemo(() => {
    const suggested = (models[form.provider] && models[form.provider].suggested) || [];
    const values = [...new Set([...suggested, form.model].filter(Boolean))];

    return values.map((model) => ({
      key: model,
      value: model,
      text:
        models[form.provider] && model === models[form.provider].default
          ? `${model} (default)`
          : model,
    }));
  }, [models, form.provider, form.model]);

  const isProviderChanged = !!item && form.provider !== item.provider;
  const needsApiKey = !item || !item.hasApiKey || isProviderChanged || isReplacingKey;

  const handleFieldChange = useCallback((_, { name, value }) => {
    setForm((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'provider' && { model: '' }),
    }));
    setTestResult(null);
    setSavedAt(null);
  }, []);

  const handleSmartTriageToggle = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      isSmartTriageEnabled: !prev.isSmartTriageEnabled,
    }));
    setSavedAt(null);
  }, []);

  const handleOptionToggle = useCallback((_, { name }) => {
    setForm((prev) => ({
      ...prev,
      triageOptions: {
        ...prev.triageOptions,
        [name]: !prev.triageOptions[name],
      },
    }));
    setSavedAt(null);
  }, []);

  const handleInstructionsChange = useCallback((_, { value }) => {
    setForm((prev) => ({
      ...prev,
      triageOptions: {
        ...prev.triageOptions,
        instructions: value,
      },
    }));
    setSavedAt(null);
  }, []);

  const handleReplaceKeyClick = useCallback(() => {
    setIsReplacingKey(true);
  }, []);

  const handleTestClick = useCallback(async () => {
    setIsTesting(true);
    setTestResult(null);

    try {
      const body = await api.testAiIntegration(
        projectId,
        {
          provider: form.provider,
          model: form.model || null,
          ...(form.apiKey.trim() && { apiKey: form.apiKey.trim() }),
        },
        getHeaders(),
      );

      setTestResult(body.item);
    } catch (e) {
      setTestResult({
        ok: false,
        error: e.message || 'Unknown error',
      });
    } finally {
      setIsTesting(false);
    }
  }, [projectId, form.provider, form.model, form.apiKey]);

  const handleSubmit = useCallback(async () => {
    if (needsApiKey && !form.apiKey.trim()) {
      setError(t('common.apiKey'));
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const body = await api.updateAiIntegration(
        projectId,
        {
          provider: form.provider,
          model: form.model || null,
          timezone: form.timezone,
          isSmartTriageEnabled: form.isSmartTriageEnabled,
          triageOptions: form.triageOptions,
          ...(form.apiKey.trim() && { apiKey: form.apiKey.trim() }),
        },
        getHeaders(),
      );

      setItem(body.item);
      setForm(buildForm(body.item));
      setIsReplacingKey(false);
      setSavedAt(new Date());
    } catch (e) {
      setError(e.message || 'Unable to save AI integration');
    } finally {
      setIsSaving(false);
    }
  }, [projectId, form, needsApiKey, t]);

  const handleDeleteConfirm = useCallback(async () => {
    try {
      await api.deleteAiIntegration(projectId, getHeaders());
    } catch (e) {
      setError(e.message || 'Unable to remove AI integration');
    }

    setItem(null);
    setForm(buildForm(null));
    setJobs([]);
    setTestResult(null);
  }, [projectId]);

  const DeletePopup = usePopup(DeleteStep);

  if (isLoading) {
    return (
      <Tab.Pane attached={false} className={styles.wrapper}>
        <Loader active inline="centered" />
      </Tab.Pane>
    );
  }

  return (
    <Tab.Pane attached={false} className={styles.wrapper}>
      <p className={styles.description}>{t('common.aiIntegrationDescription')}</p>

      {item && item.lastError && (
        <Message
          warning
          size="small"
          content={t('common.apiKeyRejected', {
            date: item.lastErrorAt ? new Date(item.lastErrorAt).toLocaleString() : '',
            error: item.lastError,
          })}
        />
      )}

      <Form onSubmit={handleSubmit}>
        <Form.Field>
          <label htmlFor="aiProvider">{t('common.aiProvider')}</label>
          <Dropdown
            selection
            fluid
            id="aiProvider"
            name="provider"
            options={PROVIDER_OPTIONS}
            value={form.provider}
            onChange={handleFieldChange}
          />
        </Form.Field>

        <Form.Field>
          <label htmlFor="aiModel">{t('common.aiModel')}</label>
          <Dropdown
            search
            selection
            allowAdditions
            clearable
            fluid
            id="aiModel"
            name="model"
            placeholder={
              (models[form.provider] && models[form.provider].default) || t('common.aiModel')
            }
            options={modelOptions}
            value={form.model}
            onChange={handleFieldChange}
            onAddItem={handleFieldChange}
          />
          <div className={styles.hint}>{t('common.aiModelHint')}</div>
        </Form.Field>

        <Form.Field>
          <label htmlFor="aiApiKey">{t('common.apiKey')}</label>
          {needsApiKey ? (
            <Input
              fluid
              id="aiApiKey"
              type="password"
              name="apiKey"
              autoComplete="off"
              placeholder={form.provider === 'anthropic' ? 'sk-ant-...' : 'sk-...'}
              value={form.apiKey}
              onChange={handleFieldChange}
            />
          ) : (
            <div className={styles.savedKey}>
              <span>{t('common.apiKeySaved', { last4: item.apiKeyLast4 })}</span>
              <Button type="button" size="mini" onClick={handleReplaceKeyClick}>
                {t('action.replaceApiKey')}
              </Button>
            </div>
          )}
        </Form.Field>

        <div className={styles.testRow}>
          <Button
            type="button"
            size="small"
            loading={isTesting}
            disabled={isTesting || (needsApiKey && !form.apiKey.trim())}
            onClick={handleTestClick}
          >
            {t('action.testConnection')}
          </Button>
          {testResult &&
            (testResult.ok ? (
              <Label color="green" basic>
                {t('common.connectionWorks', { model: testResult.model })}
              </Label>
            ) : (
              <Label color="red" basic>
                {t('common.connectionFailed', { error: testResult.error })}
              </Label>
            ))}
        </div>

        <Form.Field>
          <label htmlFor="aiTimezone">{t('common.timezone')}</label>
          <Dropdown
            search
            selection
            fluid
            id="aiTimezone"
            name="timezone"
            options={timezoneOptions}
            value={form.timezone}
            onChange={handleFieldChange}
          />
          <div className={styles.hint}>{t('common.timezoneHint')}</div>
        </Form.Field>

        <Header as="h4" className={styles.sectionHeader}>
          <Radio
            toggle
            checked={form.isSmartTriageEnabled}
            label={t('common.smartTriage')}
            onChange={handleSmartTriageToggle}
          />
        </Header>
        <p className={styles.hint}>{t('common.smartTriageDescription')}</p>

        <div className={styles.options}>
          <Form.Field>
            <Checkbox
              name="setDueDate"
              label={t('common.setDueDateWhenMissing')}
              checked={form.triageOptions.setDueDate}
              disabled={!form.isSmartTriageEnabled}
              onChange={handleOptionToggle}
            />
          </Form.Field>
          <Form.Field>
            <Checkbox
              name="applyLabels"
              label={t('common.applyMatchingLabels')}
              checked={form.triageOptions.applyLabels}
              disabled={!form.isSmartTriageEnabled}
              onChange={handleOptionToggle}
            />
          </Form.Field>
          <Form.Field>
            <Checkbox
              name="moveToList"
              label={t('common.moveToMostSuitableColumn')}
              checked={form.triageOptions.moveToList}
              disabled={!form.isSmartTriageEnabled}
              onChange={handleOptionToggle}
            />
          </Form.Field>
          <Form.Field>
            <Checkbox
              name="postComment"
              label={t('common.postSummaryCommentAsPlankaAi')}
              checked={form.triageOptions.postComment}
              disabled={!form.isSmartTriageEnabled}
              onChange={handleOptionToggle}
            />
          </Form.Field>
          <Form.Field>
            <label htmlFor="aiInstructions">{t('common.customInstructions')}</label>
            <TextArea
              id="aiInstructions"
              rows={3}
              maxLength={4000}
              value={form.triageOptions.instructions}
              disabled={!form.isSmartTriageEnabled}
              placeholder={t('common.customInstructionsHint')}
              onChange={handleInstructionsChange}
            />
          </Form.Field>
        </div>

        {error && <Message negative size="small" content={error} />}

        <div className={styles.actions}>
          <Button positive type="submit" loading={isSaving} disabled={isSaving}>
            {t('action.save')}
          </Button>
          {savedAt && <span className={styles.saved}>✓</span>}
          {item && (
            <DeletePopup
              title="common.removeAiIntegration"
              content="common.areYouSureYouWantToRemoveAiIntegration"
              buttonContent="action.removeApiKey"
              onConfirm={handleDeleteConfirm}
            >
              <Button type="button" basic negative className={styles.removeButton}>
                {t('action.removeApiKey')}
              </Button>
            </DeletePopup>
          )}
        </div>
      </Form>

      {item && (
        <>
          <Header as="h4" className={styles.sectionHeader}>
            {t('common.recentReviews')}
          </Header>
          {jobs.length === 0 ? (
            <p className={styles.hint}>{t('common.noTriageRunsYet')}</p>
          ) : (
            <div className={styles.jobs}>
              {jobs.map((job) => (
                <div key={job.id} className={styles.job}>
                  <div className={styles.jobHeader}>
                    <Label size="mini" color={JOB_STATUS_COLORS[job.status]}>
                      {job.status}
                    </Label>
                    <span className={styles.jobCard}>{job.cardName || job.cardId}</span>
                    <span className={styles.jobDate}>
                      {new Date(job.updatedAt || job.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {(job.summary || job.lastError || job.reason) && (
                    <div className={styles.jobText}>
                      {job.summary || job.lastError || job.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Tab.Pane>
  );
});

AiIntegrationPane.propTypes = {
  projectId: PropTypes.string.isRequired,
};

export default AiIntegrationPane;
