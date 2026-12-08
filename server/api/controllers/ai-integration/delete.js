const Errors = {
  PROJECT_NOT_FOUND: {
    projectNotFound: 'Project not found',
  },
};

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

    const integration = await ProjectAiIntegration.destroyOne({
      projectId: project.id,
    });

    await AiTriageJob.destroy({
      projectId: project.id,
      status: AiTriageJob.Statuses.PENDING,
    });

    await sails.helpers.ai.broadcastIntegration.with({
      projectId: project.id,
      item: null,
      request: this.req,
    });

    return {
      item: integration || null,
    };
  },
};
