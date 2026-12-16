/**
 * Read-side access control for MCP tools. Mirrors what the web app shows: a user can see the
 * boards they are a member of, plus every board of the projects they manage. Admins get nothing
 * extra. Everything is evaluated per call, so removing someone from a board or a project takes
 * effect immediately.
 */

class AccessError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AccessError';
  }
}

const getAccess = async (user) => {
  const managerProjectIds = await sails.helpers.users.getManagerProjectIds(user.id);
  const boardMemberships = await sails.helpers.users.getBoardMemberships(user.id);
  const membershipByBoardId = _.keyBy(boardMemberships, 'boardId');

  const [managerBoards, membershipBoards] = await Promise.all([
    managerProjectIds.length > 0 ? sails.helpers.projects.getBoards(managerProjectIds) : [],
    boardMemberships.length > 0
      ? sails.helpers.boards.getMany({
          id: sails.helpers.utils.mapRecords(boardMemberships, 'boardId'),
        })
      : [],
  ]);

  const boards = _.uniqBy([...managerBoards, ...membershipBoards], 'id');
  const projectIds = _.uniq(sails.helpers.utils.mapRecords(boards, 'projectId'));
  const projects = projectIds.length > 0 ? await sails.helpers.projects.getMany(projectIds) : [];

  return {
    user,
    boards: _.sortBy(boards, 'position'),
    boardById: _.keyBy(boards, 'id'),
    boardIds: sails.helpers.utils.mapRecords(boards),
    projects: _.sortBy(projects, 'name'),
    projectById: _.keyBy(projects, 'id'),
    managerProjectIds,
    membershipByBoardId,
  };
};

const getBoardRole = (access, boardId) => {
  const board = access.boardById[boardId];

  if (!board) {
    return null;
  }

  if (access.managerProjectIds.includes(board.projectId)) {
    return 'manager';
  }

  const membership = access.membershipByBoardId[boardId];
  return membership ? membership.role : null;
};

const assertBoard = (access, boardId) => {
  const board = access.boardById[boardId];

  if (!board) {
    throw new AccessError(`Board ${boardId} not found or not accessible`);
  }

  return board;
};

const assertProject = (access, projectId) => {
  const project = access.projectById[projectId];

  if (!project) {
    throw new AccessError(`Project ${projectId} not found or not accessible`);
  }

  return project;
};

const assertCard = async (access, cardId) => {
  const card = await Card.findOne(cardId);

  if (!card || !access.boardById[card.boardId]) {
    throw new AccessError(`Card ${cardId} not found or not accessible`);
  }

  return card;
};

const assertScope = (ctx, scope) => {
  if (!ctx.scopes.includes(scope)) {
    throw new AccessError(`This token does not have the "${scope}" scope`);
  }
};

module.exports = {
  AccessError,
  getAccess,
  getBoardRole,
  assertBoard,
  assertProject,
  assertCard,
  assertScope,
};
