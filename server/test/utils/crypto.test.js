const { expect } = require('chai');

const { encrypt, decrypt } = require('../../utils/crypto');

describe('crypto utils', () => {
  let previousEncryptionKey;
  let previousSecretKey;

  before(() => {
    previousEncryptionKey = process.env.ENCRYPTION_KEY;
    previousSecretKey = process.env.SECRET_KEY;

    delete process.env.ENCRYPTION_KEY;
    process.env.SECRET_KEY = 'test-secret';
  });

  after(() => {
    if (previousEncryptionKey === undefined) {
      delete process.env.ENCRYPTION_KEY;
    } else {
      process.env.ENCRYPTION_KEY = previousEncryptionKey;
    }

    process.env.SECRET_KEY = previousSecretKey;
  });

  it('round-trips a secret', () => {
    const payload = encrypt('sk-ant-123456');

    expect(payload).to.match(/^v1:/);
    expect(payload).to.not.include('sk-ant-123456');
    expect(decrypt(payload)).to.equal('sk-ant-123456');
  });

  it('produces a different ciphertext every time', () => {
    expect(encrypt('same')).to.not.equal(encrypt('same'));
  });

  it('rejects tampered payloads', () => {
    const [version, iv, tag, ciphertext] = encrypt('secret').split(':');
    const tampered = Buffer.from(ciphertext, 'base64');
    tampered[0] ^= 1; // eslint-disable-line no-bitwise

    expect(() => decrypt([version, iv, tag, tampered.toString('base64')].join(':'))).to.throw();
  });

  it('uses ENCRYPTION_KEY when set', () => {
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const payload = encrypt('secret');

    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 8).toString('base64');
    expect(() => decrypt(payload)).to.throw();

    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    expect(decrypt(payload)).to.equal('secret');

    delete process.env.ENCRYPTION_KEY;
  });
});
