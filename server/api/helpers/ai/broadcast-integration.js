/**
 * Notifies project managers (and admins viewing the project) that the AI integration changed.
 * The payload never contains the API key (see ProjectAiIntegration.customToJSON).
 */
module.exports = {
  inputs: {
    projectId: {
      type: 'string',
      required: true,
    },
    item: {
      type: 'ref',
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    const managerUserIds = await sails.helpers.projects.getManagerUserIds(inputs.projectId);
    const adminIds = await sails.helpers.users.getAdminIds();

    _.union(managerUserIds, adminIds).forEach((userId) => {
      sails.sockets.broadcast(
        `user:${userId}`,
        'aiIntegrationUpdate',
        {
          projectId: inputs.projectId,
          item: inputs.item || null,
        },
        inputs.request,
      );
    });
  },
};
