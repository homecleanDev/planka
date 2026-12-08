let cachedSystemUserId;

/**
 * Returns the "Planka AI" system user (created by migration). Used as the actor for Smart Triage
 * comments and due-date reminders.
 */
module.exports = {
  async fn() {
    if (cachedSystemUserId) {
      const user = await User.findOne({
        id: cachedSystemUserId,
        deletedAt: null,
      });

      if (user) {
        return user;
      }
    }

    const user = await User.findOne({
      email: User.SYSTEM_USER_EMAIL,
      isSystem: true,
      deletedAt: null,
    });

    if (!user) {
      throw new Error('System user is missing. Run the database migrations.');
    }

    cachedSystemUserId = user.id;
    return user;
  },
};
