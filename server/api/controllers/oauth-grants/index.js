/**
 * Lists the OAuth apps (e.g. claude.ai, ChatGPT) connected to the current user's account.
 */
module.exports = {
  async fn() {
    const { currentUser } = this.req;

    const grants = await OauthGrant.find({
      userId: currentUser.id,
    });

    const clientIds = _.uniq(sails.helpers.utils.mapRecords(grants, 'clientId'));
    const clients = clientIds.length > 0 ? await OauthClient.find({ clientId: clientIds }) : [];
    const clientById = _.keyBy(clients, 'clientId');

    const items = _.map(_.groupBy(grants, 'clientId'), (clientGrants, clientId) => {
      const client = clientById[clientId];

      return {
        clientId,
        clientName: (client && client.clientName) || 'Unknown app',
        scopes: _.uniq(_.flatten(clientGrants.map((grant) => grant.scopes || []))),
        connectedAt: _.min(clientGrants.map((grant) => grant.createdAt)),
        lastUsedAt: _.max(clientGrants.map((grant) => grant.lastUsedAt).filter(Boolean)) || null,
      };
    });

    return {
      items: _.orderBy(items, ['connectedAt'], ['desc']),
    };
  },
};
