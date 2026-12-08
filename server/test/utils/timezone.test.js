const { expect } = require('chai');

const { formatLocal, isValidTimezone, zonedLocalToUtc } = require('../../utils/timezone');

describe('timezone utils', () => {
  it('validates IANA timezones', () => {
    expect(isValidTimezone('Asia/Manila')).to.equal(true);
    expect(isValidTimezone('Not/AZone')).to.equal(false);
    expect(isValidTimezone('')).to.equal(false);
  });

  it('formats local wall-clock time', () => {
    const local = formatLocal(new Date('2026-12-08T01:30:00Z'), 'Asia/Manila');

    expect(local.dateTime).to.equal('2026-12-08T09:30');
    expect(local.date).to.equal('2026-12-08');
    expect(local.weekday).to.equal('Tuesday');
  });

  it('converts local time to UTC', () => {
    expect(zonedLocalToUtc('2026-12-08T17:00', 'Asia/Manila').toISOString()).to.equal(
      '2026-12-08T09:00:00.000Z',
    );
    expect(zonedLocalToUtc('2026-12-08', 'UTC').toISOString()).to.equal(
      '2026-12-08T00:00:00.000Z',
    );
  });

  it('handles daylight saving time', () => {
    // New York is UTC-4 in July and UTC-5 in December
    expect(zonedLocalToUtc('2026-07-01T12:00', 'America/New_York').toISOString()).to.equal(
      '2026-07-01T16:00:00.000Z',
    );
    expect(zonedLocalToUtc('2026-12-01T12:00', 'America/New_York').toISOString()).to.equal(
      '2026-12-01T17:00:00.000Z',
    );
  });

  it('returns null for unparseable values', () => {
    expect(zonedLocalToUtc('tomorrow', 'UTC')).to.equal(null);
    expect(zonedLocalToUtc(null, 'UTC')).to.equal(null);
  });
});
