const express = require("express");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const requireAuth = require("../middleware/auth");
const User = require("../models/User");

const router = express.Router();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// POST /payment/create-subscription
// Called from the frontend "Upgrade" button — returns a subscription object
// whose id is passed to Razorpay Checkout on the client.
router.post("/create-subscription", requireAuth, async (req, res) => {
  try {
    const subscription = await razorpay.subscriptions.create({
      plan_id: process.env.RAZORPAY_PLAN_ID,
      customer_notify: 1,
      total_count: 12, // e.g. 12 monthly cycles; Razorpay auto-renews within this
      notes: { userId: req.user._id.toString() }
    });

    req.user.razorpaySubscriptionId = subscription.id;
    await req.user.save();

    res.json({ subscriptionId: subscription.id, keyId: process.env.RAZORPAY_KEY_ID });
  } catch (err) {
    console.error("Create subscription error:", err.message);
    res.status(500).json({ message: "Failed to create subscription." });
  }
});

// POST /payment/webhook
// Razorpay calls this on subscription lifecycle events.
// IMPORTANT: this route needs the raw request body for signature
// verification — see the express.raw() middleware wired in server.js.
router.post("/webhook", async (req, res) => {
  const signature = req.headers["x-razorpay-signature"];
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(req.body) // raw Buffer, set via express.raw() in server.js
    .digest("hex");

  if (signature !== expectedSignature) {
    return res.status(400).json({ message: "Invalid webhook signature." });
  }

  const event = JSON.parse(req.body.toString());
  const subEntity = event?.payload?.subscription?.entity;

  if (!subEntity) {
    return res.status(200).json({ received: true }); // nothing actionable
  }

  const user = await User.findOne({ razorpaySubscriptionId: subEntity.id });
  if (!user) {
    return res.status(200).json({ received: true }); // unknown subscription, ignore
  }

  switch (event.event) {
    case "subscription.activated":
    case "subscription.charged":
      user.isPro = true;
      user.subscriptionStatus = "active";
      break;
    case "subscription.cancelled":
    case "subscription.completed":
      user.isPro = false;
      user.subscriptionStatus = "cancelled";
      break;
    case "subscription.pending":
    case "subscription.halted":
      user.subscriptionStatus = "past_due";
      break;
    default:
      break;
  }

  await user.save();
  res.status(200).json({ received: true });
});

module.exports = router;
