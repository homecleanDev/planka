/**
 * Remembers where to send the user after signing in (e.g. back to the OAuth consent page when an
 * MCP client such as claude.ai asks for access while the user is logged out).
 */

const KEY = 'postLoginRedirect';

// Only same-app relative paths are allowed (prevents open redirects)
const isSafePath = (value) => typeof value === 'string' && /^\/(?!\/)/.test(value);

export const setPostLoginRedirect = (path) => {
  if (!isSafePath(path)) {
    return;
  }

  try {
    window.sessionStorage.setItem(KEY, path);
  } catch {} // eslint-disable-line no-empty
};

export const takePostLoginRedirect = () => {
  try {
    const path = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);

    return isSafePath(path) ? path : null;
  } catch {
    return null;
  }
};
