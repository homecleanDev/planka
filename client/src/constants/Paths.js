import Config from './Config';

const ROOT = `${Config.BASE_PATH}/`;
const LOGIN = `${Config.BASE_PATH}/login`;
const OIDC_CALLBACK = `${Config.BASE_PATH}/oidc-callback`;
const TWO_FACTOR = `${Config.BASE_PATH}/2fa`;
const PROJECTS = `${Config.BASE_PATH}/projects/:id`;
const BOARDS = `${Config.BASE_PATH}/boards/:id`;
const CARDS = `${Config.BASE_PATH}/cards/:id`;
const OAUTH_CONSENT = `${Config.BASE_PATH}/oauth/consent`;

export default {
  ROOT,
  LOGIN,
  OIDC_CALLBACK,
  TWO_FACTOR,
  PROJECTS,
  BOARDS,
  CARDS,
  OAUTH_CONSENT,
};
