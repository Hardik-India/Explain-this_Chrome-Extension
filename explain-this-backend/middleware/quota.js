const FREE_DAILY_QUOTA = parseInt(process.env.FREE_DAILY_QUOTA || "10", 10);

// Resets quota if the last reset was on a previous day (simple UTC-day check)
function resetQuotaIfNewDay(user) {
  const now = new Date();
  const lastReset = new Date(user.quotaResetAt);

  const isNewDay =
    now.getUTCFullYear() !== lastReset.getUTCFullYear() ||
    now.getUTCMonth() !== lastReset.getUTCMonth() ||
    now.getUTCDate() !== lastReset.getUTCDate();

  if (isNewDay) {
    user.quotaUsedToday = 0;
    user.quotaResetAt = now;
  }
}

async function checkQuota(req, res, next) {
  const user = req.user;

  if (user.isPro) {
    return next(); // Pro users bypass quota entirely
  }

  resetQuotaIfNewDay(user);

  if (user.quotaUsedToday >= FREE_DAILY_QUOTA) {
    return res.status(429).json({
      message: `Daily free limit reached (${FREE_DAILY_QUOTA}/day). Upgrade to Pro for unlimited explanations.`
    });
  }

  next();
}

module.exports = { checkQuota, FREE_DAILY_QUOTA };
