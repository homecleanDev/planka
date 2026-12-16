module.exports = {
  inputs: {
    record: {
      type: 'ref',
      required: true,
    },
    request: {
      type: 'ref',
    },
  },

  async fn(inputs) {
    await IdentityProviderUser.destroy({
      userId: inputs.record.id,
    });

    await ProjectManager.destroy({
      userId: inputs.record.id,
    });

    await BoardMembership.destroy({
      userId: inputs.record.id,
    });

    await CardSubscription.destroy({
      userId: inputs.record.id,
    });

    await CardMembership.destroy({
      userId: inputs.record.id,
    });

    const user = await User.updateOne({
      id: inputs.record.id,
      deletedAt: null,
    }).set({
      deletedAt: new Date().toISOString(),
    });

    if (user) {
      // Cut off every way of acting as this user: API tokens, OAuth apps (MCP) and login sessions
      await sails.helpers.apiTokens.revokeAllForUser(user.id);

      await Session.update({
        userId: user.id,
        deletedAt: null,
      }).set({
        deletedAt: new Date().toISOString(),
      });

      sails.sockets.broadcast(`@user:${user.id}`, 'logout');
      sails.sockets.leaveAll(`@user:${user.id}`);

      /* const projectIds = await sails.helpers.users.getManagerProjectIds(user.id);

      const userIds = _.union(
        [user.id],
        await sails.helpers.users.getAdminIds(),
        await sails.helpers.projects.getManagerAndBoardMemberUserIds(projectIds),
      ); */

      const users = await sails.helpers.users.getMany();
      const userIds = [inputs.record.id, ...sails.helpers.utils.mapRecords(users)];

      userIds.forEach((userId) => {
        sails.sockets.broadcast(
          `user:${userId}`,
          'userDelete',
          {
            item: user,
          },
          inputs.request,
        );
      });
    }

    return user;
  },
};
