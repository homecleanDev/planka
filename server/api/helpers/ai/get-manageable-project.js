/**
 * Loads a project and checks that the user may manage its AI integration
 * (project managers and admins).
 */
module.exports = {
  inputs: {
    projectId: {
      type: 'string',
      required: true,
    },
    user: {
      type: 'ref',
      required: true,
    },
  },

  exits: {
    projectNotFound: {},
  },

  async fn(inputs) {
    const project = await Project.findOne(inputs.projectId);

    if (!project) {
      throw 'projectNotFound';
    }

    if (!inputs.user.isAdmin) {
      const isProjectManager = await sails.helpers.users.isProjectManager(
        inputs.user.id,
        project.id,
      );

      if (!isProjectManager) {
        throw 'projectNotFound'; // Forbidden
      }
    }

    return project;
  },
};
