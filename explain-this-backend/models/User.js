const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },

    // Subscription state
    isPro: { type: Boolean, default: false },
    razorpaySubscriptionId: { type: String, default: null },
    subscriptionStatus: {
      type: String,
      enum: ["none", "active", "cancelled", "past_due"],
      default: "none"
    },

    // Free-tier quota tracking (resets daily)
    quotaUsedToday: { type: Number, default: 0 },
    quotaResetAt: { type: Date, default: () => new Date() },

    // Explanation history (kept simple; cap length in the route logic)
    history: [
      {
        text: String,
        explanation: String,
        createdAt: { type: Date, default: Date.now }
      }
    ]
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
