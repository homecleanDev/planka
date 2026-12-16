const crypto = require('crypto');

const { sha256 } = require('./crypto');

const Prefixes = {
  PERSONAL: 'plk_',
  OAUTH_ACCESS: 'plka_',
  OAUTH_REFRESH: 'plkr_',
  OAUTH_CODE: 'plkc_',
};

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const TOKEN_LENGTH = 40;

const randomString = (length = TOKEN_LENGTH) => {
  const bytes = crypto.randomBytes(length * 2);
  let result = '';

  for (let i = 0; i < bytes.length && result.length < length; i += 1) {
    // Rejection sampling keeps the distribution uniform (248 = 62 * 4)
    if (bytes[i] < 248) {
      result += ALPHABET[bytes[i] % ALPHABET.length];
    }
  }

  return result.length === length ? result : randomString(length);
};

const generateToken = (prefix) => `${prefix}${randomString()}`;

const hashToken = (token) => sha256(token);

const getTokenHint = (token) => `${token.slice(0, token.indexOf('_') + 1)}…${token.slice(-4)}`;

const getTokenType = (token) => {
  if (typeof token !== 'string') {
    return null;
  }

  if (token.startsWith(Prefixes.OAUTH_ACCESS)) {
    return 'oauth';
  }

  if (token.startsWith(Prefixes.PERSONAL)) {
    return 'personal';
  }

  return null;
};

module.exports = {
  Prefixes,
  generateToken,
  hashToken,
  getTokenHint,
  getTokenType,
};
