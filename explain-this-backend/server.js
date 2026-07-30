require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const connectDB = require("./config/db");

const authRoutes = require("./routes/auth");
const explainRoutes = require("./routes/explain");
const paymentRoutes = require("./routes/payment");

const app = express();

connectDB();

// CORS: restrict to your extension's origin in production.
// Chrome extension origins look like: chrome-extension://<EXTENSION_ID>
app.use(
  cors({
    origin: [`chrome-extension://${process.env.EXTENSION_ID}`],
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

// Razorpay webhook needs the RAW body for signature verification.
// This must be registered with express.raw() BEFORE express.json() runs
// on the same path, so we skip the global JSON parser for that one route.
app.use((req, res, next) => {
  if (req.originalUrl === "/payment/webhook") {
    return next();
  }
  express.json()(req, res, next);
});
app.use("/payment/webhook", express.raw({ type: "application/json" }));

// Serves static assets (checkout.css, etc.) from /public.
// /checkout itself is handled separately below since it needs the
// Razorpay key injected server-side before being sent.
app.use(express.static(path.join(__dirname, "public")));

// Routes
app.use("/", authRoutes);           // /signup, /login, /me
app.use("/explain", explainRoutes); // /explain
app.use("/payment", paymentRoutes); // /payment/create-subscription, /payment/webhook

// Serves the hosted checkout page, injecting the public Razorpay key
// server-side so it's never hardcoded in a static file.
app.get("/checkout", (req, res) => {
  const filePath = path.join(__dirname, "public", "checkout.html");
  let html = fs.readFileSync(filePath, "utf8");
  html = html.replace(
    "window.__RAZORPAY_KEY_ID__",
    JSON.stringify(process.env.RAZORPAY_KEY_ID)
  );
  res.send(html);
});

app.get("/health", (req, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));