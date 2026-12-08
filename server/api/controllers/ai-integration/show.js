const { MODELS } = require('../../../utils/ai');

const Errors = {
  PROJECT_NOT_FOUND: {
    projectNotFound: 'Project not found',
  },
};

const JOBS_LIMIT = 10;

module.exports = {
  inputs: {
    projectId: {
      type: 'string',
      regex: /^[0-9]+$/,
      required: true,
    },
  },

  exits: {
    projectNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const project = await sails.helpers.ai
      .getManageableProject(inputs.projectId, currentUser)
      .intercept('projectNotFound', () => Errors.PROJECT_NOT_FOUND);

    const integration = await ProjectAiIntegration.findOne({
      projectId: project.id,
    });

    const jobs = await AiTriageJob.find({
      projectId: project.id,
    })
      .sort('createdAt DESC')
      .limit(JOBS_LIMIT);

    const cardIds = _.uniq(sails.helpers.utils.mapRecords(jobs, 'cardId'));
    const cards = cardIds.length > 0 ? await Card.find({ id: cardIds }) : [];
    const cardById = _.keyBy(cards, 'id');

    return {
      item: integration || null,
      included: {
        models: MODELS,
        jobs: jobs.map((job) => ({
          id: job.id,
          cardId: job.cardId,
          cardName: cardById[job.cardId] ? cardById[job.cardId].name : null,
          status: job.status,
          trigger: job.trigger,
          attempts: job.attempts,
          lastError: job.lastError,
          summary: job.result && job.result.decision ? job.result.decision.summary : null,
          applied: job.result ? job.result.applied || null : null,
          reason: job.result ? job.result.reason || null : null,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt,
        })),
      },
    };
  },
};
