const Errors = {
  CARD_NOT_FOUND: {
    cardNotFound: 'Card not found',
  },
  NOT_ENOUGH_RIGHTS: {
    notEnoughRights: 'Not enough rights',
  },
  AI_NOT_CONFIGURED: {
    aiNotConfigured: 'AI integration is not configured for this project',
  },
};

/**
 * Re-runs Smart Triage for a card on demand (board editors and project managers).
 */
module.exports = {
  inputs: {
    cardId: {
      type: 'string',
      regex: /^[0-9]+$/,
      required: true,
    },
  },

  exits: {
    cardNotFound: {
      responseType: 'notFound',
    },
    notEnoughRights: {
      responseType: 'forbidden',
    },
    aiNotConfigured: {
      responseType: 'unprocessableEntity',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const { card, project } = await sails.helpers.cards
      .getProjectPath(inputs.cardId)
      .intercept('pathNotFound', () => Errors.CARD_NOT_FOUND);

    const boardMembership = await BoardMembership.findOne({
      boardId: card.boardId,
      userId: currentUser.id,
    });

    if (!boardMembership) {
      const isProjectManager = await sails.helpers.users.isProjectManager(
        currentUser.id,
        project.id,
      );

      if (!isProjectManager) {
        throw Errors.CARD_NOT_FOUND; // Forbidden
      }
    } else if (boardMembership.role !== BoardMembership.Roles.EDITOR) {
      throw Errors.NOT_ENOUGH_RIGHTS;
    }

    const job = await sails.helpers.ai.enqueueTriage.with({
      card,
      projectId: project.id,
      trigger: AiTriageJob.Triggers.MANUAL,
      delayMs: 0,
      force: true,
    });

    if (!job) {
      throw Errors.AI_NOT_CONFIGURED;
    }

    return {
      item: {
        id: job.id,
        cardId: job.cardId,
        status: job.status,
      },
    };
  },
};
