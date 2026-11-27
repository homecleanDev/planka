const crypto = require('crypto');

/*
 * Two-factor authentication primitives:
 * - TOTP (RFC 6238 / RFC 4226) compatible with Google Authenticator, Authy, 1Password, etc.
 * - One-time email codes
 */

const Methods = {
  EMAIL: 'email',
  TOTP: 'totp',
};

const TOTP_DIGITS = 6;
const TOTP_PERIOD = 30; // seconds
const TOTP_WINDOW = 1; // accept one step before/after to tolerate clock drift

const EMAIL_CODE_LENGTH = 6;
const EMAIL_CODE_TTL = 10 * 60 * 1000; // 10 minutes
const EMAIL_CODE_RESEND_INTERVAL = 60 * 1000; // 1 minute

const CHALLENGE_TTL = 10 * 60; // seconds
const MAX_FAILED_ATTEMPTS = 5;

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32Encode = (buffer) => {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < buffer.length; i += 1) {
    value = (value << 8) | buffer[i]; // eslint-disable-line no-bitwise
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]; // eslint-disable-line no-bitwise
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]; // eslint-disable-line no-bitwise
  }

  return output;
};

const base32Decode = (input) => {
  const cleanInput = input.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase();

  let bits = 0;
  let value = 0;
  const output = [];

  for (let i = 0; i < cleanInput.length; i += 1) {
    const index = BASE32_ALPHABET.indexOf(cleanInput[i]);

    if (index === -1) {
      throw new Error('Invalid base32 character');
    }

    value = (value << 5) | index; // eslint-disable-line no-bitwise
    bits += 5;

    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255); // eslint-disable-line no-bitwise
      bits -= 8;
    }
  }

  return Buffer.from(output);
};

const generateTotpSecret = () => base32Encode(crypto.randomBytes(20));

const generateHotp = (secret, counter) => {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counterBuffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf; // eslint-disable-line no-bitwise

  /* eslint-disable no-bitwise */
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  /* eslint-enable no-bitwise */

  return (binary % 10 ** TOTP_DIGITS).toString().padStart(TOTP_DIGITS, '0');
};

const getCurrentTotpStep = (now = Date.now()) => Math.floor(now / 1000 / TOTP_PERIOD);

const safeEqual = (a, b) => {
  const aBuffer = Buffer.from(a);
  const bBuffer = Buffer.from(b);

  return aBuffer.length === bBuffer.length && crypto.timingSafeEqual(aBuffer, bBuffer);
};

/**
 * Returns the matched time step, or null when the code is invalid.
 * Steps <= lastUsedStep are rejected to prevent code replay.
 */
const verifyTotp = (secret, code, lastUsedStep = null) => {
  const cleanCode = String(code).replace(/\s+/g, '');

  if (!/^\d+$/.test(cleanCode) || cleanCode.length !== TOTP_DIGITS) {
    return null;
  }

  const currentStep = getCurrentTotpStep();

  for (let offset = -TOTP_WINDOW; offset <= TOTP_WINDOW; offset += 1) {
    const step = currentStep + offset;

    if (
      (lastUsedStep === null || step > lastUsedStep) &&
      safeEqual(generateHotp(secret, step), cleanCode)
    ) {
      return step;
    }
  }

  return null;
};

const buildOtpauthUrl = (secret, accountName, issuer) => {
  const label = encodeURIComponent(`${issuer}:${accountName}`);

  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD),
  });

  return `otpauth://totp/${label}?${params.toString()}`;
};

const generateEmailCode = () =>
  crypto
    .randomInt(0, 10 ** EMAIL_CODE_LENGTH)
    .toString()
    .padStart(EMAIL_CODE_LENGTH, '0');

// Codes are bound to their purpose ("setup" or "login") so one can't be used for the other
const hashEmailCode = (code, purpose, secret) =>
  crypto.createHmac('sha256', secret).update(`${purpose}:${code}`).digest('hex');

const verifyEmailCode = (code, purpose, hash, expiresAt, secret) => {
  if (!hash || !expiresAt || new Date(expiresAt) < new Date()) {
    return false;
  }

  const cleanCode = String(code).replace(/\s+/g, '');

  if (!/^\d+$/.test(cleanCode)) {
    return false;
  }

  return safeEqual(hashEmailCode(cleanCode, purpose, secret), hash);
};

module.exports = {
  Methods,
  EMAIL_CODE_TTL,
  EMAIL_CODE_RESEND_INTERVAL,
  CHALLENGE_TTL,
  MAX_FAILED_ATTEMPTS,
  base32Encode,
  base32Decode,
  generateTotpSecret,
  generateHotp,
  getCurrentTotpStep,
  verifyTotp,
  buildOtpauthUrl,
  generateEmailCode,
  hashEmailCode,
  verifyEmailCode,
};
