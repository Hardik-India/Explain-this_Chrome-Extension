const express = require("express");
const User = require("../models/User");
const requireAuth = require("../middleware/auth");
const { checkQuota, FREE_DAILY_QUOTA } = require("../middleware/quota");
const { getExplanation } = require("../services/groq");

const router = express.Router();

const MAX_INPUT_LENGTH = 2000; // guard against oversized/abusive requests
const MAX_HISTORY_ITEMS = 100;

// POST /explain
router.post("/", requireAuth, checkQuota, async (req, res) => {
  try {
    const { text, depth } = req.body;

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ message: "No text provided to explain." });
    }

    if (text.length > MAX_INPUT_LENGTH) {
      return res
        .status(400)
        .json({ message: `Selected text is too long (max ${MAX_INPUT_LENGTH} characters).` });
    }

    const explanation = await getExplanation(text.trim(), depth);

    const user = req.user;

    if (!user.isPro) {
      user.quotaUsedToday += 1;
    }

    user.history.unshift({ text: text.trim(), explanation });
    if (user.history.length > MAX_HISTORY_ITEMS) {
      user.history = user.history.slice(0, MAX_HISTORY_ITEMS);
    }

    await user.save();

    const remainingQuota = user.isPro
      ? null
      : Math.max(FREE_DAILY_QUOTA - user.quotaUsedToday, 0);

    res.json({
      explanation,
      isPro: user.isPro,
      remainingQuota
    });
  } catch (err) {
    console.error("Explain route error:", err.message);
    if (err.cause) {
      console.error("Underlying cause:", err.cause);
    }
    res.status(500).json({ message: "Failed to generate explanation. Try again shortly." });
  }
});

module.exports = router;