const { expect } = require('chai');

const {
  Prefixes,
  generateToken,
  getTokenHint,
  getTokenType,
  hashToken,
} = require('../../utils/api-tokens');

describe('api token utils', () => {
  it('generates prefixed, random tokens', () => {
    const a = generateToken(Prefixes.PERSONAL);
    const b = generateToken(Prefixes.PERSONAL);

    expect(a).to.match(/^plk_[A-Za-z0-9]{40}$/);
    expect(a).to.not.equal(b);
  });

  it('detects token types', () => {
    expect(getTokenType(generateToken(Prefixes.PERSONAL))).to.equal('personal');
    expect(getTokenType(generateToken(Prefixes.OAUTH_ACCESS))).to.equal('oauth');
    // Refresh tokens and authorization codes are never accepted as bearer tokens
    expect(getTokenType(generateToken(Prefixes.OAUTH_REFRESH))).to.equal(null);
    expect(getTokenType(generateToken(Prefixes.OAUTH_CODE))).to.equal(null);
    expect(getTokenType('eyJhbGciOiJIUzI1NiJ9.x.y')).to.equal(null);
    expect(getTokenType(undefined)).to.equal(null);
  });

  it('hashes deterministically and builds a safe hint', () => {
    const token = generateToken(Prefixes.PERSONAL);

    expect(hashToken(token)).to.equal(hashToken(token));
    expect(hashToken(token)).to.have.length(64);
    expect(getTokenHint(token)).to.equal(`plk_…${token.slice(-4)}`);
  });
});
