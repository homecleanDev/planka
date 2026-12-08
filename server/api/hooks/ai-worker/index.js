/**
 * ai-worker hook
 *
 * @description :: Processes queued Smart Triage jobs (`ai_triage_job`). Jobs are claimed with
 *                 `FOR UPDATE SKIP LOCKED`, so running several server instances is safe.
 */

const POLL_INTERVAL_MS = 5 * 1000;
const BATCH_SIZE = 5;
const MAX_ATTEMPTS = 3;
const STUCK_AFTER_MINUTES = 5;
const RETENTION_DAYS = 30;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

const NOW_SQL = "timezone('utc', now())";

module.exports = function defineAiWorkerHook(sails) {
  let isTicking = false;
  let lastCleanupAt = 0;

  const claimJobs = async () => {
    const { rows } = await sails.sendNativeQuery(
      `UPDATE ai_triage_job
       SET status = 'running', started_at = ${NOW_SQL}, attempts = attempts + 1, updated_at = ${NOW_SQL}
       WHERE id IN (
         SELECT id FROM ai_triage_job
         WHERE status = 'pending' AND run_after <= ${NOW_SQL}
         ORDER BY run_after
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       RETURNING id`,
      [BATCH_SIZE],
    );

    if (rows.length === 0) {
      return [];
    }

    return AiTriageJob.find({
      id: rows.map(({ id }) => String(id)),
    });
  };

  const requeueStuckJobs = () =>
    sails.sendNativeQuery(
      `UPDATE ai_triage_job
       SET status = 'pending', updated_at = ${NOW_SQL}
       WHERE status = 'running' AND started_at < ${NOW_SQL} - interval '${STUCK_AFTER_MINUTES} minutes'`,
    );

  const cleanupOldJobs = () =>
    sails.sendNativeQuery(
      `DELETE FROM ai_triage_job
       WHERE status IN ('done', 'skipped', 'failed') AND created_at < ${NOW_SQL} - interval '${RETENTION_DAYS} days'`,
    );

  const finishJob = (job, values) =>
    AiTriageJob.updateOne({
      id: job.id,
    }).set(values);

  const processJob = async (job) => {
    try {
      const { status, result } = await sails.helpers.ai.triageCard(job);

      await finishJob(job, {
        status,
        result,
        lastError: null,
      });
    } catch (rawError) {
      const error = rawError && rawError.raw ? rawError.raw : rawError;
      const message = (error && error.message) || String(error);

      sails.log.warn(`Smart Triage job ${job.id} failed (attempt ${job.attempts}): ${message}`);

      if (error && error.isAuthError) {
        await ProjectAiIntegration.updateOne({
          projectId: job.projectId,
        }).set({
          lastError: message,
          lastErrorAt: new Date().toISOString(),
        });
      }

      const canRetry =
        !(error && error.isAuthError) &&
        (!error || error.isRetryable !== false) &&
        job.attempts < MAX_ATTEMPTS;

      if (canRetry) {
        await finishJob(job, {
          status: AiTriageJob.Statuses.PENDING,
          lastError: message,
          runAfter: new Date(Date.now() + 30 * 1000 * 2 ** (job.attempts - 1)).toISOString(),
        });
      } else {
        await finishJob(job, {
          status: AiTriageJob.Statuses.FAILED,
          lastError: message,
        });
      }
    }
  };

  const tick = async () => {
    if (isTicking) {
      return;
    }

    isTicking = true;

    try {
      await requeueStuckJobs();

      const jobs = await claimJobs();
      await Promise.all(jobs.map(processJob));

      if (Date.now() - lastCleanupAt > CLEANUP_INTERVAL_MS) {
        lastCleanupAt = Date.now();
        await cleanupOldJobs();
      }
    } catch (error) {
      sails.log.error(`Smart Triage worker error: ${error}`);
    } finally {
      isTicking = false;
    }
  };

  return {
    /**
     * Runs when this Sails app loads/lifts.
     */

    async initialize() {
      sails.log.info('Initializing custom hook (`ai-worker`)');

      sails.on('lifted', () => {
        const interval = setInterval(tick, POLL_INTERVAL_MS);
        interval.unref();
      });
    },

    tick,
  };
};
