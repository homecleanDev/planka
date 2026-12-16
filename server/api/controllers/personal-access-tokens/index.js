module.exports = {
  async fn() {
    const { currentUser } = this.req;

    const personalAccessTokens = await PersonalAccessToken.find({
      userId: currentUser.id,
    }).sort('createdAt DESC');

    return {
      items: personalAccessTokens,
    };
  },
};
