// background.js — Manifest V3 service worker
// Handles context menu creation and routes the click to the content script

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "explain-this",
    title: "Explain This",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "explain-this" && info.selectionText) {
    chrome.tabs.sendMessage(
      tab.id,
      { type: "EXPLAIN_TEXT", text: info.selectionText },
      () => {
        if (chrome.runtime.lastError) {
          console.warn(
            "Explain This: no content script on this tab. Refresh the page and try again.",
            chrome.runtime.lastError.message
          );
        }
      }
    );
  }
});

// Central place where the extension talks to your backend.
// Kept in the background worker (not content.js) so the backend URL
// and any future auth headers/tokens stay out of the page context.
async function requestExplanation(text, depth = "default") {
  const BACKEND_URL = "http://localhost:3000/explain";

  const { authToken } = await chrome.storage.local.get("authToken");

  const response = await fetch(BACKEND_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
    },
    body: JSON.stringify({ text, depth })
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || `Request failed (${response.status})`);
  }

  return response.json(); // expected shape: { explanation, remainingQuota, isPro }
}

// Creates a Razorpay subscription via the backend, then opens the hosted
// checkout page in a new tab. Shared by both the popup and the in-page
// "Upgrade to Pro" prompt so there's one source of truth for this flow.
async function requestCheckout() {
  const BASE_URL = "http://localhost:3000";
  const { authToken } = await chrome.storage.local.get("authToken");

  if (!authToken) {
    throw new Error("Please log in from the extension icon first.");
  }

  const response = await fetch(`${BASE_URL}/payment/create-subscription`, {
    method: "POST",
    headers: { Authorization: `Bearer ${authToken}` }
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Could not start checkout.");
  }

  chrome.tabs.create({
    url: `${BASE_URL}/checkout?subscription_id=${data.subscriptionId}`
  });
}

// Listen for the content script asking us to fetch an explanation
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "FETCH_EXPLANATION") {
    requestExplanation(message.text, message.depth)
      .then((data) => sendResponse({ success: true, data }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true; // keep the message channel open for the async response
  }

  if (message.type === "START_CHECKOUT") {
    requestCheckout()
      .then(() => sendResponse({ success: true }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }
});