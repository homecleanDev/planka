import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import {
  Accordion,
  Button,
  Checkbox,
  Form,
  Header,
  Icon,
  Input,
  Label,
  Message,
  Tab,
} from 'semantic-ui-react';

import api from '../../../api';
import Config from '../../../constants/Config';
import { getAccessToken } from '../../../utils/access-token-storage';

import styles from './AiAssistantsPane.module.scss';

const MCP_URL = `${Config.SERVER_BASE_URL.replace(/\/+$/, '')}/mcp`;

const getHeaders = () => ({
  Authorization: `Bearer ${getAccessToken()}`,
});

const formatDate = (value) => (value ? new Date(value).toLocaleString() : '—');

const copyToClipboard = (text) => {
  try {
    navigator.clipboard.writeText(text);
  } catch {} // eslint-disable-line no-empty
};

const CopyField = React.memo(({ value }) => {
  const [isCopied, setIsCopied] = useState(false);

  const handleCopy = useCallback(() => {
    copyToClipboard(value);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 1500);
  }, [value]);

  return (
    <Input
      fluid
      readOnly
      value={value}
      action={{
        icon: isCopied ? 'check' : 'copy',
        type: 'button',
        onClick: handleCopy,
      }}
    />
  );
});

CopyField.propTypes = {
  value: PropTypes.string.isRequired,
};

const Snippet = React.memo(({ children }) => <pre className={styles.snippet}>{children}</pre>);

Snippet.propTypes = {
  children: PropTypes.node.isRequired,
};

const AiAssistantsPane = React.memo(() => {
  const [t] = useTranslation();

  const [tokens, setTokens] = useState([]);
  const [grants, setGrants] = useState([]);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newToken, setNewToken] = useState(null);
  const [activeGuide, setActiveGuide] = useState(-1);

  const load = useCallback(async () => {
    try {
      const [{ items: tokenItems }, { items: grantItems }] = await Promise.all([
        api.getPersonalAccessTokens(getHeaders()),
        api.getOauthGrants(getHeaders()),
      ]);

      setTokens(tokenItems);
      setGrants(grantItems);
    } catch (e) {
      setError(e.message || 'Error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = useCallback(async () => {
    if (!name.trim()) {
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const { item, included } = await api.createPersonalAccessToken(
        {
          name: name.trim(),
          scopes: isReadOnly ? ['read'] : ['read', 'write'],
        },
        getHeaders(),
      );

      setTokens((prev) => [item, ...prev]);
      setNewToken(included.token);
      setName('');
      setIsReadOnly(false);
    } catch (e) {
      setError(e.message || 'Error');
    } finally {
      setIsCreating(false);
    }
  }, [name, isReadOnly]);

  const handleRevokeToken = useCallback(async (id) => {
    try {
      await api.deletePersonalAccessToken(id, getHeaders());
      setTokens((prev) => prev.filter((token) => token.id !== id));
    } catch (e) {
      setError(e.message || 'Error');
    }
  }, []);

  const handleDisconnect = useCallback(async (clientId) => {
    try {
      await api.deleteOauthGrant(clientId, getHeaders());
      setGrants((prev) => prev.filter((grant) => grant.clientId !== clientId));
    } catch (e) {
      setError(e.message || 'Error');
    }
  }, []);

  const handleGuideClick = useCallback((_, { index }) => {
    setActiveGuide((prev) => (prev === index ? -1 : index));
  }, []);

  const tokenPlaceholder = newToken || 'plk_your_token';

  const guides = useMemo(
    () => [
      {
        title: 'Claude (claude.ai, Claude Desktop)',
        content: (
          <ol className={styles.steps}>
            <li>{t('common.mcpGuideClaudeStep1')}</li>
            <li>{t('common.mcpGuideClaudeStep2')}</li>
            <li>{t('common.mcpGuideClaudeStep3')}</li>
          </ol>
        ),
      },
      {
        title: 'ChatGPT',
        content: (
          <ol className={styles.steps}>
            <li>{t('common.mcpGuideChatGptStep1')}</li>
            <li>{t('common.mcpGuideChatGptStep2')}</li>
            <li>{t('common.mcpGuideClaudeStep3')}</li>
          </ol>
        ),
      },
      {
        title: 'Claude Code',
        content: (
          <>
            <p>{t('common.mcpGuideTokenIntro')}</p>
            <Snippet>
              {`claude mcp add --transport http planka ${MCP_URL} \\\n  --header "Authorization: Bearer ${tokenPlaceholder}"`}
            </Snippet>
          </>
        ),
      },
      {
        title: 'Cursor',
        content: (
          <>
            <p>{t('common.mcpGuideCursor')}</p>
            <Snippet>
              {JSON.stringify(
                {
                  mcpServers: {
                    planka: {
                      url: MCP_URL,
                      headers: {
                        Authorization: `Bearer ${tokenPlaceholder}`,
                      },
                    },
                  },
                },
                null,
                2,
              )}
            </Snippet>
          </>
        ),
      },
    ],
    [t, tokenPlaceholder],
  );

  return (
    <Tab.Pane attached={false} className={styles.wrapper}>
      <p className={styles.description}>{t('common.aiAssistantsDescription')}</p>

      {error && <Message negative size="small" content={error} onDismiss={() => setError(null)} />}

      <Header as="h4" className={styles.sectionHeader}>
        {t('common.mcpServerUrl')}
      </Header>
      <CopyField value={MCP_URL} />

      <Accordion fluid styled className={styles.guides}>
        {guides.map((guide, index) => (
          <React.Fragment key={guide.title}>
            <Accordion.Title
              active={activeGuide === index}
              index={index}
              onClick={handleGuideClick}
            >
              <Icon name="dropdown" />
              {guide.title}
            </Accordion.Title>
            <Accordion.Content active={activeGuide === index}>{guide.content}</Accordion.Content>
          </React.Fragment>
        ))}
      </Accordion>

      <Header as="h4" className={styles.sectionHeader}>
        {t('common.connectedApps')}
      </Header>
      {grants.length === 0 ? (
        <p className={styles.hint}>{t('common.noConnectedApps')}</p>
      ) : (
        <div className={styles.items}>
          {grants.map((grant) => (
            <div key={grant.clientId} className={styles.item}>
              <div className={styles.itemMain}>
                <div className={styles.itemName}>{grant.clientName}</div>
                <div className={styles.itemMeta}>
                  {grant.scopes.includes('write') ? t('common.readAndWrite') : t('common.readOnly')}
                  {' · '}
                  {t('common.lastUsed', { date: formatDate(grant.lastUsedAt) })}
                </div>
              </div>
              <Button size="mini" basic negative onClick={() => handleDisconnect(grant.clientId)}>
                {t('action.disconnect')}
              </Button>
            </div>
          ))}
        </div>
      )}

      <Header as="h4" className={styles.sectionHeader}>
        {t('common.personalAccessTokens')}
      </Header>
      <p className={styles.hint}>{t('common.personalAccessTokensDescription')}</p>

      {newToken && (
        <Message warning className={styles.newToken} onDismiss={() => setNewToken(null)}>
          <Message.Header>{t('common.copyYourTokenNow')}</Message.Header>
          <CopyField value={newToken} />
        </Message>
      )}

      <Form onSubmit={handleCreate} className={styles.createForm}>
        <Form.Group inline unstackable className={styles.createRow}>
          <Form.Input
            width={9}
            placeholder={t('common.tokenNamePlaceholder')}
            maxLength={64}
            value={name}
            onChange={(_, { value }) => setName(value)}
          />
          <Form.Field width={4}>
            <Checkbox
              label={t('common.readOnly')}
              checked={isReadOnly}
              onChange={() => setIsReadOnly((prev) => !prev)}
            />
          </Form.Field>
          <Button positive type="submit" loading={isCreating} disabled={isCreating || !name.trim()}>
            {t('action.createToken')}
          </Button>
        </Form.Group>
      </Form>

      {tokens.length > 0 && (
        <div className={styles.items}>
          {tokens.map((token) => (
            <div key={token.id} className={styles.item}>
              <div className={styles.itemMain}>
                <div className={styles.itemName}>
                  {token.name}{' '}
                  <Label size="mini" basic>
                    {token.scopes.includes('write')
                      ? t('common.readAndWrite')
                      : t('common.readOnly')}
                  </Label>
                </div>
                <div className={styles.itemMeta}>
                  <code>{token.tokenHint}</code>
                  {' · '}
                  {t('common.lastUsed', { date: formatDate(token.lastUsedAt) })}
                </div>
              </div>
              <Button size="mini" basic negative onClick={() => handleRevokeToken(token.id)}>
                {t('action.revoke')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Tab.Pane>
  );
});

export default AiAssistantsPane;
