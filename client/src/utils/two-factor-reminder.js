// "Set up later" for the mandatory 2FA setup is remembered per user, per browser, until midnight.

const getKey = (userId) => `twoFactorSetupSkippedUntil:${userId}`;

export const skipTwoFactorSetupForToday = (userId) => {
  const tomorrow = new Date();
  tomorrow.setHours(24, 0, 0, 0); // next local midnight

  try {
    window.localStorage.setItem(getKey(userId), String(tomorrow.getTime()));
  } catch {} // eslint-disable-line no-empty
};

export const isTwoFactorSetupSkipped = (userId) => {
  let value;
  try {
    value = window.localStorage.getItem(getKey(userId));
  } catch {
    return false;
  }

  if (!value) {
    return false;
  }

  if (Date.now() < Number(value)) {
    return true;
  }

  try {
    window.localStorage.removeItem(getKey(userId));
  } catch {} // eslint-disable-line no-empty

  return false;
};

export const clearTwoFactorSetupSkip = (userId) => {
  try {
    window.localStorage.removeItem(getKey(userId));
  } catch {} // eslint-disable-line no-empty
};
