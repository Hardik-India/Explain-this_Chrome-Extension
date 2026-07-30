const BACKEND_URL = "http://localhost:3000";
const FREE_DAILY_QUOTA = 10; // mirrors backend default, used only for the visual bar

const statusEl = document.getElementById("status");
const quotaBar = document.getElementById("quota-bar");
const quotaFill = document.getElementById("quota-fill");
const loggedOutView = document.getElementById("logged-out-view");
const loggedInView = document.getElementById("logged-in-view");

const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const submitBtn = document.getElementById("submit-btn");
const errorMsg = document.getElementById("error-msg");
const toggleMode = document.getElementById("toggle-mode");

const upgradeBtn = document.getElementById("upgrade-btn");
const logoutBtn = document.getElementById("logout-btn");

let mode = "login"; // or "signup"

function showError(message) {
  errorMsg.textContent = message;
  errorMsg.hidden = false;
}

function clearError() {
  errorMsg.hidden = true;
}

function setQuotaBar(remainingQuota) {
  quotaBar.hidden = false;
  const usedPct = Math.max(
    0,
    Math.min(100, ((FREE_DAILY_QUOTA - remainingQuota) / FREE_DAILY_QUOTA) * 100)
  );
  quotaFill.style.width = `${100 - usedPct}%`; // fill shows remaining, drains as quota is used
  quotaFill.classList.remove("is-gold");
}

function setProState() {
  quotaBar.hidden = false;
  quotaFill.style.width = "100%";
  quotaFill.classList.add("is-gold");
}

async function init() {
  const { authToken } = await chrome.storage.local.get("authToken");

  if (!authToken) {
    statusEl.textContent = "Log in to start using Explain This.";
    statusEl.className = "panel__label";
    quotaBar.hidden = true;
    loggedOutView.hidden = false;
    loggedInView.hidden = true;
    return;
  }

  try {
    const res = await fetch(`${BACKEND_URL}/me`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });

    if (!res.ok) throw new Error("Session expired");
    const data = await res.json();

    loggedOutView.hidden = true;
    loggedInView.hidden = false;

    if (data.isPro) {
      statusEl.textContent = "Pro plan — unlimited explanations";
      statusEl.className = "panel__label is-pro";
      setProState();
      upgradeBtn.hidden = true;
    } else {
      statusEl.textContent = `Free plan — ${data.remainingQuota} explanations left today`;
      statusEl.className = "panel__label";
      setQuotaBar(data.remainingQuota);
      upgradeBtn.hidden = false;
    }
  } catch (err) {
    await chrome.storage.local.remove("authToken");
    statusEl.textContent = "Session expired. Please log in again.";
    statusEl.className = "panel__label is-error";
    quotaBar.hidden = true;
    loggedOutView.hidden = false;
    loggedInView.hidden = true;
  }
}

toggleMode.addEventListener("click", () => {
  mode = mode === "login" ? "signup" : "login";
  submitBtn.textContent = mode === "login" ? "Log In" : "Create Account";
  toggleMode.textContent =
    mode === "login" ? "New here? Create an account" : "Already have an account? Log in";
  clearError();
});

submitBtn.addEventListener("click", async () => {
  clearError();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showError("Enter both email and password.");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Please wait…";

  try {
    const endpoint = mode === "login" ? "/login" : "/signup";
    const res = await fetch(`${BACKEND_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      showError(data.message || "Something went wrong.");
      return;
    }

    await chrome.storage.local.set({ authToken: data.token });
    init();
  } catch (err) {
    showError("Could not reach server. Try again shortly.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = mode === "login" ? "Log In" : "Create Account";
  }
});

upgradeBtn.addEventListener("click", async () => {
  const { authToken } = await chrome.storage.local.get("authToken");
  if (!authToken) return;

  const originalContent = upgradeBtn.innerHTML;
  upgradeBtn.disabled = true;
  upgradeBtn.innerHTML = `<span>Starting checkout…</span>`;

  try {
    const res = await fetch(`${BACKEND_URL}/payment/create-subscription`, {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}` }
    });
    const data = await res.json();

    if (!res.ok) {
      statusEl.textContent = data.message || "Could not start checkout.";
      statusEl.className = "panel__label is-error";
      return;
    }

    chrome.tabs.create({
      url: `${BACKEND_URL}/checkout?subscription_id=${data.subscriptionId}`
    });
  } catch (err) {
    statusEl.textContent = "Could not reach server. Try again shortly.";
    statusEl.className = "panel__label is-error";
  } finally {
    upgradeBtn.disabled = false;
    upgradeBtn.innerHTML = originalContent;
  }
});

logoutBtn.addEventListener("click", async () => {
  await chrome.storage.local.remove("authToken");
  init();
});

init();