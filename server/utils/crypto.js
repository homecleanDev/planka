const crypto = require('crypto');

/**
 * Symmetric encryption for secrets stored at rest (e.g. AI provider API keys).
 *
 * Format: `v1:<iv base64>:<auth tag base64>:<ciphertext base64>` (AES-256-GCM).
 *
 * The key is taken from `ENCRYPTION_KEY` (32 bytes, base64 or hex). If it is not set, a key is
 * derived from `SECRET_KEY` using HKDF so existing installations work without extra setup.
 */

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

let cachedKey;
let cachedKeySource;

const parseKey = (value) => {
  const trimmed = value.trim();

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }

  const buffer = Buffer.from(trimmed, 'base64');

  if (buffer.length !== 32) {
    throw new Error('ENCRYPTION_KEY must be 32 bytes encoded as base64 or hex');
  }

  return buffer;
};

const getKey = () => {
  const source = `${process.env.ENCRYPTION_KEY || ''}|${process.env.SECRET_KEY || ''}`;

  if (cachedKey && cachedKeySource === source) {
    return cachedKey;
  }

  if (process.env.ENCRYPTION_KEY) {
    cachedKey = parseKey(process.env.ENCRYPTION_KEY);
  } else if (process.env.SECRET_KEY) {
    cachedKey = Buffer.from(
      crypto.hkdfSync(
        'sha256',
        process.env.SECRET_KEY,
        Buffer.from('planka'),
        Buffer.from('planka-secret-encryption-v1'),
        32,
      ),
    );
  } else {
    throw new Error('Either ENCRYPTION_KEY or SECRET_KEY must be set to encrypt secrets');
  }

  cachedKeySource = source;
  return cachedKey;
};

const encrypt = (plaintext) => {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    VERSION,
    iv.toString('base64'),
    tag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
};

const decrypt = (payload) => {
  if (!payload) {
    return null;
  }

  const [version, iv, tag, ciphertext] = String(payload).split(':');

  if (version !== VERSION || !iv || !tag || ciphertext === undefined) {
    throw new Error('Unsupported encrypted payload');
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));

  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

module.exports = {
  encrypt,
  decrypt,
  sha256,
};
