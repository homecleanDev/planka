const DEFAULT_DELAY_MS = 15 * 1000;

/**
 * Queues a Smart Triage run for a card if the card's project has Smart Triage enabled.
 * The delay lets webhook controllers attach members and labels before the review runs.
 */
module.exports = {
  inputs: {
    card: {
      type: 'ref',
      required: true,
    },
    projectId: {
      type: 'string',
      required: true,
    },
    trigger: {
      type: 'string',
      isIn: ['create', 'manual'],
      defaultsTo: 'create',
    },
    delayMs: {
      type: 'number',
      defaultsTo: DEFAULT_DELAY_MS,
    },
    force: {
      type: 'boolean',
      defaultsTo: false,
    },
  },

  async fn(inputs) {
    const integration = await ProjectAiIntegration.findOne({
      projectId: inputs.projectId,
    });

    if (!integration || !integration.apiKeyEncrypted) {
      return null;
    }

    if (!integration.isSmartTriageEnabled && !inputs.force) {
      return null;
    }

    return AiTriageJob.create({
      cardId: inputs.card.id,
      projectId: inputs.projectId,
      trigger: inputs.trigger,
      status: AiTriageJob.Statuses.PENDING,
      runAfter: new Date(Date.now() + inputs.delayMs).toISOString(),
    }).fetch();
  },
};
