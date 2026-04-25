importScripts("analytics.js");

const TRIAL_DAYS = 7;
const TRIAL_MS = TRIAL_DAYS * 24 * 60 * 60 * 1000;
const CAPTURE_DELAY_MS = 2300;
const CAPTURE_MIN_INTERVAL_MS = 2200;
const SELECTION_CAPTURE_DELAY_MS = 260;
let captureInProgress = false;
let lastCaptureAt = 0;

self.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  trackEvent("background_unhandled_rejection", {
    reason: event.reason?.message || String(event.reason || "unknown")
  });
});

self.addEventListener("error", (event) => {
  event.preventDefault();
  trackEvent("background_error", {
    reason: event.message || "unknown"
  });
});

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(["installedAt", "license"]);
  const updates = {};

  if (!existing.installedAt) {
    updates.installedAt = Date.now();
  }

  if (!existing.license) {
    updates.license = {
      status: "trial",
      key: "",
      activatedAt: null
    };
  }

  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }

  await trackEvent("extension_installed");
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "track-event") {
    safeRespond(trackEvent(message.name, message.params).then(() => ({ ok: true })), sendResponse);
    return true;
  }

  if (message?.type === "capture-visible-tab") {
    safeRespond(captureVisibleTab(), sendResponse);
    return true;
  }

  if (message?.type === "start-screenshot") {
    safeRespond(startScreenshot(message.mode), sendResponse);
    return true;
  }

  if (message?.type === "start-live-ocr") {
    safeRespond(startLiveOcr(message.mode), sendResponse);
    return true;
  }

  if (message?.type === "get-entitlement") {
    safeRespond(getEntitlement(), sendResponse);
    return true;
  }

  if (message?.type === "activate-license") {
    safeRespond(activateLicense(message.key), sendResponse);
    return true;
  }

  return false;
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "quick-screenshot") {
    trackEvent("shortcut_screenshot");
    startScreenshot("visible").catch((error) => {
      trackEvent("screenshot_failed", { reason: error.message || "unknown" });
    });
  }
});

async function captureVisibleTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.windowId) {
      return { ok: false, error: "No active tab found." };
    }

    const dataUrl = await captureVisibleTabThrottled(tab.windowId);

    return {
      ok: true,
      dataUrl,
      fileName: `web-pro-screenshot-${new Date().toISOString().replace(/[:.]/g, "-")}.png`
    };
  } catch (error) {
    return { ok: false, error: error.message || "Screenshot failed." };
  }
}

async function startScreenshot(mode = "visible") {
  await trackEvent("screenshot_started", { mode });

  if (captureInProgress) {
    return { ok: false, error: "A capture is already running. Please wait." };
  }

  const entitlement = await getEntitlement();
  if (entitlement.locked) {
    return { ok: false, error: "Trial ended. Activate paid version to continue." };
  }

  captureInProgress = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.windowId) {
      return { ok: false, error: "No active tab found." };
    }

    if (mode === "selected") {
      return await captureSelectedArea(tab);
    }

    if (mode === "full") {
      return await captureFullPage(tab);
    }

    const dataUrl = await captureVisibleTabThrottled(tab.windowId);
    return await openScreenshotEditor({
      mode: "visible",
      dataUrl,
      fileName: makeScreenshotName("visible")
    });
  } catch (error) {
    return { ok: false, error: error.message || "Screenshot failed." };
  } finally {
    captureInProgress = false;
  }
}

async function startLiveOcr(mode = "visible") {
  await trackEvent("live_ocr_started", { mode });

  if (captureInProgress) {
    return { ok: false, error: "A capture is already running. Please wait." };
  }

  const entitlement = await getEntitlement();
  if (entitlement.locked) {
    return { ok: false, error: "Trial ended. Activate paid version to continue." };
  }

  captureInProgress = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.windowId) {
      return { ok: false, error: "No active tab found." };
    }

    if (mode === "selected") {
      const payload = await getSelectedCapturePayload(tab);
      if (!payload.ok) return payload;
      return await openOcrPage(payload);
    }

    if (mode === "full") {
      const payload = await getFullPagePayload(tab);
      return await openOcrPage(payload);
    }

    const dataUrl = await captureVisibleTabThrottled(tab.windowId);
    return await openOcrPage({
      ok: true,
      mode: "visible",
      dataUrl,
      sourceUrl: tab.url || "",
      fileName: makeScreenshotName("live-ocr")
    });
  } catch (error) {
    return { ok: false, error: error.message || "Live OCR failed." };
  } finally {
    captureInProgress = false;
  }
}

async function captureSelectedArea(tab) {
  const payload = await getSelectedCapturePayload(tab);
  if (!payload.ok) return payload;

  return openScreenshotEditor({
    mode: "selected",
    dataUrl: payload.dataUrl,
    crop: payload.crop,
    fileName: makeScreenshotName("selected")
  });
}

async function getSelectedCapturePayload(tab) {
  let selection;

  try {
    selection = await chrome.tabs.sendMessage(tab.id, { type: "start-area-selection" });
  } catch (error) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"]
    });
    selection = await chrome.tabs.sendMessage(tab.id, { type: "start-area-selection" });
  }

  if (!selection?.ok) {
    return { ok: false, error: selection?.error || "Selection cancelled." };
  }

  await delay(SELECTION_CAPTURE_DELAY_MS);
  const [{ result: viewport }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({
      width: window.innerWidth,
      height: window.innerHeight,
      visualWidth: window.visualViewport?.width || window.innerWidth,
      visualHeight: window.visualViewport?.height || window.innerHeight,
      visualOffsetLeft: window.visualViewport?.offsetLeft || 0,
      visualOffsetTop: window.visualViewport?.offsetTop || 0,
      devicePixelRatio: window.devicePixelRatio || 1
    })
  });

  const dataUrl = await captureVisibleTabThrottled(tab.windowId);
  return {
    ok: true,
    mode: "selected",
    dataUrl,
    crop: {
      ...selection.rect,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      visualWidth: viewport.visualWidth,
      visualHeight: viewport.visualHeight,
      visualOffsetLeft: viewport.visualOffsetLeft,
      visualOffsetTop: viewport.visualOffsetTop,
      devicePixelRatio: viewport.devicePixelRatio,
      unit: "css"
    },
    sourceUrl: tab.url || "",
    fileName: makeScreenshotName("selected")
  };
}

async function captureFullPage(tab) {
  const payload = await getFullPagePayload(tab);
  return openScreenshotEditor({
    mode: "full",
    metrics: payload.metrics,
    segments: payload.segments,
    fileName: makeScreenshotName("full-page")
  });
}

async function getFullPagePayload(tab) {
  const [{ result: metrics }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => ({
      originalX: window.scrollX,
      originalY: window.scrollY,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      pageWidth: Math.max(
        document.documentElement.scrollWidth,
        document.body?.scrollWidth || 0
      ),
      pageHeight: Math.max(
        document.documentElement.scrollHeight,
        document.body?.scrollHeight || 0
      ),
      dpr: window.devicePixelRatio || 1
    })
  });

  const segments = [];
  const maxY = Math.max(0, metrics.pageHeight - metrics.viewportHeight);
  const steps = [];

  for (let y = 0; y <= maxY; y += metrics.viewportHeight) {
    steps.push(y);
  }

  if (steps[steps.length - 1] !== maxY) {
    steps.push(maxY);
  }

  for (const y of steps) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (scrollY) => window.scrollTo(0, scrollY),
      args: [y]
    });
    await delay(CAPTURE_DELAY_MS);
    const dataUrl = await captureVisibleTabThrottled(tab.windowId);
    segments.push({ y, dataUrl });
  }

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (x, y) => window.scrollTo(x, y),
    args: [metrics.originalX, metrics.originalY]
  });

  return {
    ok: true,
    mode: "full",
    metrics,
    segments,
    sourceUrl: tab.url || "",
    fileName: makeScreenshotName("full-page")
  };
}

async function openScreenshotEditor(payload) {
  await chrome.storage.session.set({ pendingScreenshot: payload });
  await chrome.tabs.create({ url: chrome.runtime.getURL("editor.html") });
  await trackEvent("screenshot_editor_opened", { mode: payload.mode });
  return { ok: true };
}

async function openOcrPage(payload) {
  await chrome.storage.session.set({ pendingOcrCapture: payload });
  await chrome.tabs.create({ url: chrome.runtime.getURL("ocr.html") });
  await trackEvent("live_ocr_page_opened", { mode: payload.mode });
  return { ok: true };
}

async function getEntitlement() {
  const { installedAt = Date.now(), license = {} } = await chrome.storage.local.get([
    "installedAt",
    "license"
  ]);

  const expiresAt = installedAt + TRIAL_MS;
  const now = Date.now();
  const isPro = license.status === "pro";
  const trialActive = now < expiresAt;
  const daysLeft = Math.max(0, Math.ceil((expiresAt - now) / (24 * 60 * 60 * 1000)));

  return {
    isPro,
    trialActive,
    locked: !isPro && !trialActive,
    daysLeft,
    installedAt,
    expiresAt,
    license
  };
}

async function activateLicense(key = "") {
  const normalized = key.trim().toUpperCase();

  if (!isValidLicenseKey(normalized)) {
    return {
      ok: false,
      error: "Enter a valid paid license key."
    };
  }

  const license = {
    status: "pro",
    key: normalized,
    activatedAt: Date.now()
  };

  await chrome.storage.local.set({ license });
  await trackEvent("license_activated");

  return {
    ok: true,
    license
  };
}

function isValidLicenseKey(key) {
  return /^PRO-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key);
}

function makeScreenshotName(type) {
  return `web-pro-${type}-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
}

async function captureVisibleTabThrottled(windowId) {
  const elapsed = Date.now() - lastCaptureAt;

  if (elapsed < CAPTURE_MIN_INTERVAL_MS) {
    await delay(CAPTURE_MIN_INTERVAL_MS - elapsed);
  }

  try {
    lastCaptureAt = Date.now();
    return await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  } catch (error) {
    const message = error.message || "Screenshot failed.";

    if (!message.includes("MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND")) {
      throw error;
    }

    await delay(CAPTURE_MIN_INTERVAL_MS * 2);
    lastCaptureAt = Date.now();

    try {
      return await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
    } catch (retryError) {
      throw new Error("Chrome is limiting screenshots. Wait a few seconds and try again.");
    }
  }
}

function safeRespond(promise, sendResponse) {
  promise
    .then((response) => sendResponse(response))
    .catch((error) => {
      sendResponse({
        ok: false,
        error: error.message || "Request failed."
      });
    });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
