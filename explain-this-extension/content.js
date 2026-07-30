// content.js — runs on every page, detects text selection,
// shows a floating "Explain This" button, and renders the result tooltip.

let floatingBtn = null;
let resultBox = null;
let lastSelectionText = "";

function removeFloatingBtn() {
  if (floatingBtn) {
    floatingBtn.remove();
    floatingBtn = null;
  }
}

function removeResultBox() {
  if (resultBox) {
    resultBox.remove();
    resultBox = null;
  }
}

// Show a small floating button near the end of the user's selection
function showFloatingButton(x, y) {
  removeFloatingBtn();

  floatingBtn = document.createElement("div");
  floatingBtn.id = "explain-this-btn";
  floatingBtn.textContent = "Explain this";
  floatingBtn.style.left = `${x}px`;
  floatingBtn.style.top = `${y}px`;

  floatingBtn.addEventListener("mousedown", (e) => {
    // mousedown (not click) fires before the browser clears the selection
    e.preventDefault();
    e.stopPropagation();
    handleExplainClick(x, y);
  });

  document.body.appendChild(floatingBtn);
}

function showLoadingBox(x, y) {
  removeResultBox();

  resultBox = document.createElement("div");
  resultBox.id = "explain-this-box";
  resultBox.style.left = `${x}px`;
  resultBox.style.top = `${y + 24}px`;
  resultBox.innerHTML = `
    <div class="et-beam-top"></div>
    <div class="et-loading">
      <div class="et-loading-label">Explaining…</div>
      <div class="et-beam-loading"></div>
    </div>
  `;
  document.body.appendChild(resultBox);
}

function renderResult(explanation, meta) {
  if (!resultBox) return;

  const quotaLine =
    meta && meta.isPro
      ? `<div class="et-meta et-pro">Pro — unlimited</div>`
      : meta
      ? `<div class="et-meta">${meta.remainingQuota} explanations left today</div>`
      : "";

  resultBox.innerHTML = `
    <div class="et-beam-top"></div>
    <div class="et-header">
      <span>Explanation</span>
      <button class="et-close">&times;</button>
    </div>
    <div class="et-body">${escapeHtml(explanation)}</div>
    ${quotaLine}
  `;

  resultBox.querySelector(".et-close").addEventListener("click", removeResultBox);
}

function renderError(message) {
  if (!resultBox) return;

  const isQuotaError = /quota|limit|upgrade/i.test(message);

  resultBox.innerHTML = `
    <div class="et-beam-top"></div>
    <div class="et-header">
      <span>${isQuotaError ? "Daily limit reached" : "Something went wrong"}</span>
      <button class="et-close">&times;</button>
    </div>
    <div class="et-body et-error">
      ${escapeHtml(message)}
      ${
        isQuotaError
          ? `<div class="et-upgrade" id="et-upgrade-btn">Upgrade to Pro — ₹100/month for unlimited explanations.</div>`
          : ""
      }
    </div>
  `;

  resultBox.querySelector(".et-close").addEventListener("click", removeResultBox);

  const upgradeEl = resultBox.querySelector("#et-upgrade-btn");
  if (upgradeEl) {
    upgradeEl.addEventListener("click", handleUpgradeClick);
  }
}

function handleUpgradeClick() {
  const upgradeEl = resultBox?.querySelector("#et-upgrade-btn");
  if (upgradeEl) {
    upgradeEl.textContent = "Starting checkout…";
  }

  chrome.runtime.sendMessage({ type: "START_CHECKOUT" }, (response) => {
    if (!response || !response.success) {
      if (upgradeEl) {
        upgradeEl.textContent =
          (response && response.error) || "Could not start checkout. Try again.";
      }
      return;
    }
    // background.js already opened the checkout tab on success
    if (upgradeEl) {
      upgradeEl.textContent = "Checkout opened in a new tab";
    }
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function handleExplainClick(x, y) {
  if (!lastSelectionText) return;

  removeFloatingBtn();
  showLoadingBox(x, y);

  chrome.runtime.sendMessage(
    { type: "FETCH_EXPLANATION", text: lastSelectionText, depth: "default" },
    (response) => {
      if (!response) {
        renderError("No response from extension background service.");
        return;
      }
      if (response.success) {
        renderResult(response.data.explanation, response.data);
      } else {
        renderError(response.error || "Failed to fetch explanation.");
      }
    }
  );
}

// Detect selection and position the floating button near it
document.addEventListener("mouseup", (e) => {
  const selection = window.getSelection();
  const text = selection ? selection.toString().trim() : "";

  if (!text || text.length < 2) {
    removeFloatingBtn();
    return;
  }

  lastSelectionText = text;

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  const x = rect.right + window.scrollX;
  const y = rect.bottom + window.scrollY;

  showFloatingButton(x, y);
});

// Clicking elsewhere clears the floating button (but not the result box,
// so users can read the explanation after clicking away)
document.addEventListener("mousedown", (e) => {
  if (floatingBtn && e.target !== floatingBtn) {
    removeFloatingBtn();
  }
});

// Listen for the right-click context menu trigger from background.js
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "EXPLAIN_TEXT") {
    lastSelectionText = message.text;
    const selection = window.getSelection();
    let x = window.scrollX + 100;
    let y = window.scrollY + 100;

    if (selection && selection.rangeCount > 0) {
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      x = rect.right + window.scrollX;
      y = rect.bottom + window.scrollY;
    }

    showLoadingBox(x, y);
    handleExplainClick(x, y);
  }
});