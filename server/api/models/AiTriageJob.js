/**
 * AiTriageJob.js
 *
 * @description :: Persistent queue (and audit log) for Smart Triage runs.
 */

const Statuses = {
  PENDING: 'pending',
  RUNNING: 'running',
  DONE: 'done',
  SKIPPED: 'skipped',
  FAILED: 'failed',
};

const Triggers = {
  CREATE: 'create',
  MANUAL: 'manual',
};

module.exports = {
  Statuses,
  Triggers,

  attributes: {
    //  ╔═╗╦═╗╦╔╦╗╦╔╦╗╦╦  ╦╔═╗╔═╗
    //  ╠═╝╠╦╝║║║║║ ║ ║╚╗╔╝║╣ ╚═╗
    //  ╩  ╩╚═╩╩ ╩╩ ╩ ╩ ╚╝ ╚═╝╚═╝

    status: {
      type: 'string',
      isIn: Object.values(Statuses),
      defaultsTo: Statuses.PENDING,
    },
    trigger: {
      type: 'string',
      isIn: Object.values(Triggers),
      defaultsTo: Triggers.CREATE,
    },
    runAfter: {
      type: 'ref',
      required: true,
      columnName: 'run_after',
    },
    startedAt: {
      type: 'ref',
      columnName: 'started_at',
    },
    attempts: {
      type: 'number',
      defaultsTo: 0,
    },
    lastError: {
      type: 'string',
      allowNull: true,
      columnName: 'last_error',
    },
    result: {
      type: 'json',
    },

    //  ╔═╗╔═╗╔═╗╔═╗╔═╗╦╔═╗╔╦╗╦╔═╗╔╗╔╔═╗
    //  ╠═╣╚═╗╚═╗║ ║║  ║╠═╣ ║ ║║ ║║║║╚═╗
    //  ╩ ╩╚═╝╚═╝╚═╝╚═╝╩╩ ╩ ╩ ╩╚═╝╝╚╝╚═╝

    cardId: {
      model: 'Card',
      required: true,
      columnName: 'card_id',
    },
    projectId: {
      model: 'Project',
      required: true,
      columnName: 'project_id',
    },
  },

  tableName: 'ai_triage_job',
};
