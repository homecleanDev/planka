/**
 * reminder-scheduler hook
 *
 * @description :: Periodically sends due-soon / overdue reminders and the daily digest.
 *                 Deduplication lives in the database, so several instances can run it.
 */

const TICK_INTERVAL_MS = 5 * 60 * 1000;
const FIRST_TICK_DELAY_MS = 30 * 1000;

module.exports = function defineReminderSchedulerHook(sails) {
  let isTicking = false;

  const tick = async () => {
    if (isTicking) {
      return;
    }

    isTicking = true;

    try {
      const reminders = await sails.helpers.reminders.sendDueReminders();
      const digests = await sails.helpers.reminders.sendDigests();

      if (reminders > 0 || digests > 0) {
        sails.log.info(`Reminders: sent ${reminders} due-date reminders and ${digests} digests`);
      }
    } catch (error) {
      sails.log.error(`Reminder scheduler error: ${error}`);
    } finally {
      isTicking = false;
    }
  };

  return {
    /**
     * Runs when this Sails app loads/lifts.
     */

    async initialize() {
      sails.log.info('Initializing custom hook (`reminder-scheduler`)');

      if (!sails.config.custom.remindersEnabled) {
        return;
      }

      sails.on('lifted', () => {
        setTimeout(tick, FIRST_TICK_DELAY_MS).unref();
        setInterval(tick, TICK_INTERVAL_MS).unref();
      });
    },

    tick,
  };
};
