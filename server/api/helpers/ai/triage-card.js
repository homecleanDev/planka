const { decrypt } = require('../../../utils/crypto');
const { getProvider, getDefaultModel } = require('../../../utils/ai');
const {
  OUTPUT_SCHEMA,
  buildPrompts,
  validateDecision,
  buildComment,
} = require('../../../utils/ai/triage');

const POSITION_GAP = 65535;

/**
 * Runs Smart Triage for one job: asks the configured model for a decision, validates it against
 * the board and applies it using the regular helpers (so sockets, actions and notifications
 * behave exactly like a user change).
 *
 * Returns `{ status: 'done' | 'skipped', result }`. Provider errors are thrown (normalized
 * `AiProviderError`) so the worker can decide whether to retry.
 */
module.exports = {
  inputs: {
    job: {
      type: 'ref',
      required: true,
    },
  },

  async fn(inputs) {
    const { job } = inputs;

    const skip = (reason) => ({
      status: AiTriageJob.Statuses.SKIPPED,
      result: {
        reason,
      },
    });

    const integration = await ProjectAiIntegration.findOne({
      projectId: job.projectId,
    });

    if (!integration || !integration.apiKeyEncrypted) {
      return skip('AI integration is not configured');
    }

    if (!integration.isSmartTriageEnabled && job.trigger !== AiTriageJob.Triggers.MANUAL) {
      return skip('Smart Triage is disabled');
    }

    let path;
    try {
      path = await sails.helpers.cards.getProjectPath(job.cardId);
    } catch (error) {
      return skip('Card no longer exists');
    }

    const { card, list, board, project } = path;

    if (project.id !== job.projectId) {
      return skip('Card was moved to another project');
    }

    const options = {
      ...ProjectAiIntegration.DEFAULT_TRIAGE_OPTIONS,
      ...(integration.triageOptions || {}),
    };

    const [lists, labels, cardLabels] = await Promise.all([
      sails.helpers.boards.getLists(board.id),
      sails.helpers.boards.getLabels(board.id),
      sails.helpers.cards.getCardLabels(card.id),
    ]);

    const timezone = integration.timezone || 'UTC';

    const context = {
      card,
      list,
      lists: _.sortBy(lists, 'position'),
      labels: _.sortBy(labels, 'position'),
      cardLabelIds: sails.helpers.utils.mapRecords(cardLabels, 'labelId'),
      timezone,
      now: new Date(),
    };

    const { system, prompt, wants } = buildPrompts(context, options);

    if (!wants.dueDate && !wants.labels && !wants.list) {
      return skip('Nothing to review');
    }

    const model = integration.model || getDefaultModel(integration.provider);
    const provider = getProvider(integration.provider);

    const response = await provider.generateStructured({
      apiKey: decrypt(integration.apiKeyEncrypted),
      model,
      system,
      prompt,
      schema: OUTPUT_SCHEMA,
      maxTokens: 1024,
    });

    if (integration.lastError) {
      await ProjectAiIntegration.updateOne({
        id: integration.id,
      }).set({
        lastError: null,
        lastErrorAt: null,
      });
    }

    const decision = response.data || {};
    const validated = validateDecision(decision, context, wants);

    // The card may have changed while the model was thinking: never overwrite user changes
    const freshCard = await Card.findOne(card.id);

    if (!freshCard) {
      return skip('Card no longer exists');
    }

    const applied = {
      dueDate: null,
      labelIds: [],
      listId: null,
    };

    const systemUser = await sails.helpers.users.getSystemUser();

    const values = {};

    if (validated.dueDate && !freshCard.dueDate) {
      values.dueDate = validated.dueDate.toISOString();
      applied.dueDate = validated.dueDate;
    }

    let nextList;
    if (validated.listId && freshCard.listId === card.listId) {
      nextList = await List.findOne({
        id: validated.listId,
        boardId: board.id,
      });

      if (nextList) {
        const nextListCards = await sails.helpers.lists.getCards(nextList.id);
        const lastCard = _.last(nextListCards);

        values.list = nextList;
        values.position = (lastCard ? lastCard.position : 0) + POSITION_GAP;
        applied.listId = nextList.id;
      }
    }

    if (!_.isEmpty(values)) {
      await sails.helpers.cards.updateOne.with({
        board,
        list,
        record: freshCard,
        values,
        user: systemUser,
        notifySubscribers: false,
      });
    }

    if (validated.labelIds.length > 0) {
      const labelById = _.keyBy(labels, 'id');

      await Promise.all(
        validated.labelIds.map(async (labelId) => {
          const cardLabel = await sails.helpers.cardLabels.createOne
            .with({
              values: {
                card: freshCard,
                label: labelById[labelId],
              },
            })
            .tolerate('labelAlreadyInCard');

          if (cardLabel) {
            applied.labelIds.push(labelId);
          }
        }),
      );
    }

    let commentActionId = null;

    if (options.postComment) {
      const text = buildComment({
        applied,
        decision,
        context,
      });

      if (text) {
        const action = await sails.helpers.actions.createOne.with({
          board,
          values: {
            type: Action.Types.COMMENT_CARD,
            data: {
              text,
            },
            card: freshCard,
            user: systemUser,
          },
          withSubscriptions: false,
        });

        commentActionId = action.id;
      }
    }

    return {
      status: AiTriageJob.Statuses.DONE,
      result: {
        provider: integration.provider,
        model: response.model || model,
        usage: response.usage,
        decision,
        applied: {
          dueDate: applied.dueDate && applied.dueDate.toISOString(),
          labelIds: applied.labelIds,
          listId: applied.listId,
        },
        rejected: validated.rejected,
        commentActionId,
      },
    };
  },
};
