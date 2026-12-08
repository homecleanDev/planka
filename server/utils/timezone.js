/**
 * Small timezone helpers built on Intl (no extra dependency).
 */

const isValidTimezone = (timezone) => {
  if (!timezone || typeof timezone !== 'string') {
    return false;
  }

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }); // eslint-disable-line no-new
    return true;
  } catch (error) {
    return false;
  }
};

const getParts = (date, timezone) => {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'long',
  });

  return formatter.formatToParts(date).reduce((result, { type, value }) => {
    if (type !== 'literal') {
      result[type] = value; // eslint-disable-line no-param-reassign
    }

    return result;
  }, {});
};

// Offset of `timezone` from UTC at `date`, in milliseconds
const getOffset = (date, timezone) => {
  const parts = getParts(date, timezone);

  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );

  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
};

/**
 * Formats a date as local wall-clock time in `timezone`: `YYYY-MM-DDTHH:mm` plus the weekday.
 */
const formatLocal = (date, timezone) => {
  const parts = getParts(date, timezone);

  return {
    dateTime: `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: parts.weekday,
  };
};

const LOCAL_DATE_TIME_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/**
 * Converts a local wall-clock time (`YYYY-MM-DD` or `YYYY-MM-DDTHH:mm[:ss]`) in `timezone` to a
 * UTC Date. Returns null when the input can't be parsed.
 */
const zonedLocalToUtc = (value, timezone) => {
  const match = LOCAL_DATE_TIME_REGEX.exec(String(value || '').trim());

  if (!match) {
    return null;
  }

  const [, year, month, day, hour = '00', minute = '00', second = '00'] = match;

  const naiveUtc = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
  );

  if (Number.isNaN(naiveUtc)) {
    return null;
  }

  // Two passes handle DST transitions
  let result = naiveUtc - getOffset(new Date(naiveUtc), timezone);
  result = naiveUtc - getOffset(new Date(result), timezone);

  return new Date(result);
};

module.exports = {
  isValidTimezone,
  formatLocal,
  zonedLocalToUtc,
};
