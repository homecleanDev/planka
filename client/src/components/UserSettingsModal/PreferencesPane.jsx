import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Header, Radio, Tab } from 'semantic-ui-react';

import styles from './PreferencesPane.module.scss';

const DEFAULT_REMINDER_SETTINGS = {
  dueSoon: true,
  overdue: true,
  dailyDigest: true,
};

const PreferencesPane = React.memo(({ subscribeToOwnCards, reminderSettings, onUpdate }) => {
  const [t] = useTranslation();

  const currentReminderSettings = {
    ...DEFAULT_REMINDER_SETTINGS,
    ...(reminderSettings || {}),
  };

  const handleSubscribeToOwnCardsChange = useCallback(() => {
    onUpdate({
      subscribeToOwnCards: !subscribeToOwnCards,
    });
  }, [subscribeToOwnCards, onUpdate]);

  const handleReminderSettingChange = useCallback(
    (_, { name }) => {
      const nextReminderSettings = {
        ...DEFAULT_REMINDER_SETTINGS,
        ...(reminderSettings || {}),
      };

      nextReminderSettings[name] = !nextReminderSettings[name];

      onUpdate({
        reminderSettings: nextReminderSettings,
      });
    },
    [reminderSettings, onUpdate],
  );

  return (
    <Tab.Pane attached={false} className={styles.wrapper}>
      <Radio
        toggle
        checked={subscribeToOwnCards}
        label={t('common.subscribeToMyOwnCardsByDefault')}
        onChange={handleSubscribeToOwnCardsChange}
      />
      <Header as="h4" className={styles.sectionHeader}>
        {t('common.dueDateReminders')}
      </Header>
      <div className={styles.toggles}>
        <Radio
          toggle
          name="dueSoon"
          checked={currentReminderSettings.dueSoon}
          label={t('common.notifyMeWhenCardIsDueSoon')}
          onChange={handleReminderSettingChange}
        />
        <Radio
          toggle
          name="overdue"
          checked={currentReminderSettings.overdue}
          label={t('common.notifyMeWhenCardIsOverdue')}
          onChange={handleReminderSettingChange}
        />
        <Radio
          toggle
          name="dailyDigest"
          checked={currentReminderSettings.dailyDigest}
          label={t('common.dailyDigestEmail')}
          onChange={handleReminderSettingChange}
        />
      </div>
    </Tab.Pane>
  );
});

PreferencesPane.propTypes = {
  subscribeToOwnCards: PropTypes.bool.isRequired,
  reminderSettings: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  onUpdate: PropTypes.func.isRequired,
};

PreferencesPane.defaultProps = {
  reminderSettings: undefined,
};

export default PreferencesPane;
