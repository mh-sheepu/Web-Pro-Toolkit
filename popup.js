const PAYMENT_URL = "https://example.com/upgrade";
const DEFAULT_COLOR = "#2563EB";

const elements = {
  body: document.body,
  planStatus: document.querySelector("#planStatus"),
  trialPanel: document.querySelector("#trialPanel"),
  trialLabel: document.querySelector("#trialLabel"),
  trialCopy: document.querySelector("#trialCopy"),
  upgradeButton: document.querySelector("#upgradeButton"),
  pickColorButton: document.querySelector("#pickColorButton"),
  screenshotButton: document.querySelector("#screenshotButton"),
  recordButton: document.querySelector("#recordButton"),
  ocrButton: document.querySelector("#ocrButton"),
  seoButton: document.querySelector("#seoButton"),
  colorPreview: document.querySelector("#colorPreview"),
  hexValue: document.querySelector("#hexValue"),
  copyColorButton: document.querySelector("#copyColorButton"),
  clearHistoryButton: document.querySelector("#clearHistoryButton"),
  swatchList: document.querySelector("#swatchList"),
  ocrText: document.querySelector("#ocrText"),
  copyOcrButton: document.querySelector("#copyOcrButton"),
  clearOcrButton: document.querySelector("#clearOcrButton"),
  seoScore: document.querySelector("#seoScore"),
  seoSummary: document.querySelector("#seoSummary"),
  seoList: document.querySelector("#seoList"),
  seoMetrics: document.querySelector("#seoMetrics"),
  seoTabPanel: document.querySelector("#seoTabPanel"),
  seoDetailContent: document.querySelector("#seoDetailContent"),
  copySeoButton: document.querySelector("#copySeoButton"),
  licensePanel: document.querySelector("#licensePanel"),
  licenseKey: document.querySelector("#licenseKey"),
  activateButton: document.querySelector("#activateButton"),
  toast: document.querySelector("#toast")
};

const screenshotModeButtons = [...document.querySelectorAll("[data-screenshot-mode]")];
const ocrModeButtons = [...document.querySelectorAll("[data-ocr-mode]")];
const seoFilterButtons = [...document.querySelectorAll("[data-seo-filter]")];
const seoTabButtons = [...document.querySelectorAll("[data-seo-tab]")];
const formatButtons = [...document.querySelectorAll("[data-format]")];

let selectedColor = DEFAULT_COLOR;
let entitlement = null;
let lastScreenshot = "";
let lastSeoAudit = null;
let seoFilter = "all";
let seoTab = "tools";

init();

async function init() {
  track("popup_opened");
  await refreshEntitlement();
  await loadState();
  bindEvents();
  renderColor();
  chrome.storage.onChanged.addListener(handleStorageChange);
}

function bindEvents() {
  elements.pickColorButton.addEventListener("click", pickColor);
  elements.screenshotButton.addEventListener("click", takeScreenshot);
  elements.recordButton.addEventListener("click", () => showToast("Record coming soon."));
  elements.ocrButton.addEventListener("click", runOcr);
  elements.seoButton.addEventListener("click", runSeoAudit);
  elements.copyColorButton.addEventListener("click", copyCurrentColor);
  elements.clearHistoryButton.addEventListener("click", clearHistory);
  elements.copyOcrButton.addEventListener("click", () => copyText(elements.ocrText.value, "OCR text copied."));
  elements.clearOcrButton.addEventListener("click", clearOcrText);
  elements.copySeoButton.addEventListener("click", copySeoAudit);
  elements.activateButton.addEventListener("click", activateLicense);
  elements.upgradeButton.addEventListener("click", () => chrome.tabs.create({ url: PAYMENT_URL }));

  screenshotModeButtons.forEach((button) => {
    button.addEventListener("click", () => takeScreenshot(button.dataset.screenshotMode));
  });

  ocrModeButtons.forEach((button) => {
    button.addEventListener("click", () => runOcr(button.dataset.ocrMode));
  });

  seoFilterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      seoFilter = button.dataset.seoFilter;
      setActiveButton(seoFilterButtons, button);
      button.classList.add("is-active");
      if (lastSeoAudit) renderSeoChecks(lastSeoAudit);
    });
  });

  seoTabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      seoTab = button.dataset.seoTab;
      setActiveButton(seoTabButtons, button);
      if (lastSeoAudit) renderSeoTab(lastSeoAudit);
    });
  });

  formatButtons.forEach((button) => {
    button.addEventListener("click", () => {
      elements.hexValue.value = formatColor(selectedColor, button.dataset.format);
      copyCurrentColor();
    });
  });
}

async function refreshEntitlement() {
  entitlement = await chrome.runtime.sendMessage({ type: "get-entitlement" });
  const locked = entitlement.locked;

  elements.body.classList.toggle("is-locked", locked);
  elements.licensePanel.hidden = entitlement.isPro;
  elements.planStatus.textContent = entitlement.isPro ? "Pro" : locked ? "Locked" : "Trial";
  elements.trialLabel.textContent = entitlement.isPro ? "Paid version active" : "7-day trial";

  if (entitlement.isPro) {
    elements.trialCopy.textContent = "All professional tools are unlocked.";
  } else if (entitlement.trialActive) {
    elements.trialCopy.textContent = `${entitlement.daysLeft} day${entitlement.daysLeft === 1 ? "" : "s"} left. Upgrade to keep using every tool after trial ends.`;
  } else {
    elements.trialCopy.textContent = "Trial ended. Activate the paid version to unlock tools.";
  }

  [elements.pickColorButton, elements.screenshotButton, elements.ocrButton, elements.seoButton].forEach((button) => {
    button.disabled = locked;
  });

  screenshotModeButtons.forEach((button) => {
    button.disabled = locked;
  });

  ocrModeButtons.forEach((button) => {
    button.disabled = locked;
  });
}

async function loadState() {
  const state = await chrome.storage.local.get(["selectedColor", "colorHistory", "ocrText", "lastScreenshot"]);
  selectedColor = state.selectedColor || DEFAULT_COLOR;
  elements.ocrText.value = state.ocrText || "";
  lastScreenshot = state.lastScreenshot || "";
  renderHistory(state.colorHistory || []);
}

function handleStorageChange(changes, areaName) {
  if (areaName !== "local" || !changes.ocrText) return;
  elements.ocrText.value = changes.ocrText.newValue || "";
}

async function pickColor() {
  if (isLocked()) return;

  if (!window.EyeDropper) {
    showToast("Chrome EyeDropper is not available in this browser.");
    return;
  }

  try {
    const eyeDropper = new EyeDropper();
    const result = await eyeDropper.open();
    await setColor(result.sRGBHex);
    track("color_picked");
    showToast("Color picked.");
  } catch (error) {
    if (error.name !== "AbortError") {
      showToast("Color picker was cancelled.");
    }
  }
}

async function takeScreenshot(mode = "visible") {
  if (isLocked()) return;

  const response = await chrome.runtime.sendMessage({
    type: "start-screenshot",
    mode
  });

  if (!response.ok) {
    showToast(response.error || "Screenshot failed.");
    return;
  }

  showToast("Opening screenshot editor.");
}

async function runOcr(mode = "visible") {
  if (isLocked()) return;

  const response = await chrome.runtime.sendMessage({
    type: "start-live-ocr",
    mode
  });

  if (!response.ok) {
    showToast(response.error || "Live OCR failed.");
    return;
  }

  showToast("Opening live OCR.");
}

async function runSeoAudit() {
  if (isLocked()) return;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      showToast("No active tab found.");
      return;
    }

    let audit;
    try {
      audit = await chrome.tabs.sendMessage(tab.id, { type: "seo-audit" });
    } catch (error) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content.js"]
      });
      audit = await chrome.tabs.sendMessage(tab.id, { type: "seo-audit" });
    }

    if (!audit?.ok) {
      showToast("SEO audit failed.");
      return;
    }

    lastSeoAudit = audit;
    renderSeoAudit(audit);
    track("seo_audit_completed", { score: audit.score });
    showToast("SEO audit complete.");
  } catch (error) {
    showToast(error.message || "SEO audit failed.");
  }
}

function renderSeoAudit(audit) {
  elements.seoScore.textContent = `${audit.score}`;
  elements.seoSummary.textContent = `${audit.title || "Untitled page"} · ${audit.wordCount} words · ${audit.linkCount} links · ${audit.imageCount} images`;
  renderSeoTab(audit);
  elements.seoMetrics.textContent = "";

  const metrics = [
    ["Language", audit.lang || "Missing"],
    ["Schema", audit.schemaTypes.length ? audit.schemaTypes.join(", ") : "Missing"],
    ["Hreflang", audit.hreflangCount],
    ["Resources", `${audit.resourceCounts.css} CSS / ${audit.resourceCounts.js} JS`]
  ];

  elements.seoMetrics.append(createMetricFragment(metrics));
  renderSeoChecks(audit);
}

function renderSeoChecks(audit) {
  elements.seoList.textContent = "";
  const fragment = document.createDocumentFragment();
  audit.checks
    .filter((check) => {
      if (seoFilter === "pass") return check.pass;
      if (seoFilter === "fix") return !check.pass;
      return true;
    })
    .forEach((check) => {
      fragment.append(createSeoCheckItem(check));
    });

  elements.seoList.append(fragment);
}

function renderSeoTab(audit) {
  const tabStats = {
    headers: [
      ["H1", audit.h1Items.length, audit.h1Items.length !== 1],
      ["H2", audit.h2Count, false],
      ["Skipped", audit.skippedHeadingLevels, audit.skippedHeadingLevels > 0]
    ],
    images: [
      ["Images", audit.imageCount, false],
      ["without ALT", audit.missingAlt, audit.missingAlt > 0],
      ["without TITLE", audit.missingTitle, audit.missingTitle > 0]
    ],
    links: [
      ["Links", audit.linkCount, false],
      ["Internal", audit.internalLinks, false],
      ["Vague", audit.badLinks, audit.badLinks > 0]
    ],
    social: [
      ["OG Tags", [audit.ogTitle, audit.ogDescription, audit.ogImage].filter(Boolean).length, !audit.ogTitle || !audit.ogDescription || !audit.ogImage],
      ["Twitter", [audit.twitterCard, audit.twitterTitle, audit.twitterDescription, audit.twitterImage].filter(Boolean).length, !audit.twitterCard],
      ["Schema", audit.schemaTypes.length, audit.schemaTypes.length === 0]
    ],
    tools: [
      ["CSS", audit.resourceCounts.css, audit.resourceCounts.css > 8],
      ["JS", audit.resourceCounts.js, audit.resourceCounts.js > 15],
      ["Preload", audit.resourceCounts.preload, false]
    ]
  };

  elements.seoTabPanel.textContent = "";
  elements.seoTabPanel.append(createStatsGrid(tabStats[seoTab]));
  renderSeoDetailContent(audit);
}

function renderSeoDetailContent(audit) {
  elements.seoDetailContent.textContent = "";

  if (seoTab === "images") {
    const list = createList("alt-list");
    const fragment = document.createDocumentFragment();
    audit.imageAlts.forEach((image) => {
      const item = document.createElement("div");
      item.className = `alt-item${image.hasAlt && image.hasTitle ? "" : " is-missing"}`;
      const title = document.createElement("strong");
      const src = document.createElement("span");
      title.textContent = `#${image.index}: ALT ${image.hasAlt ? image.alt : "MISSING"} | TITLE ${image.hasTitle ? image.title : "MISSING"}`;
      src.textContent = image.src || "No source";
      item.append(title, src);

      if ((!image.hasAlt || !image.hasTitle) && image.src) {
        const openButton = document.createElement("button");
        openButton.className = "alt-link";
        openButton.type = "button";
        openButton.textContent = "Open image";
        openButton.addEventListener("click", () => chrome.tabs.create({ url: image.src }));
        item.append(openButton);
      }

      fragment.append(item);
    });
    list.append(fragment);
    elements.seoDetailContent.append(list);
    return;
  }

  if (seoTab === "tools") {
    const list = createList("meta-list");
    const fragment = document.createDocumentFragment();
    audit.allMetas.forEach((meta) => {
      fragment.append(createDetailItem(meta.key, meta.value || "No value", "meta-item"));
    });
    list.append(fragment);
    elements.seoDetailContent.append(list);
    return;
  }

  const detailMap = {
    headers: [
      ["H1 Text", audit.h1Items.join(" | ") || "Missing"],
      ["H2 Count", String(audit.h2Count)],
      ["Heading Count", String(audit.headingCount)],
      ["Skipped Levels", String(audit.skippedHeadingLevels)]
    ],
    links: [
      ["Total Links", String(audit.linkCount)],
      ["Internal Links", String(audit.internalLinks)],
      ["External Links", String(audit.externalLinks)],
      ["Vague Links", String(audit.badLinks)]
    ],
    social: [
      ["OG Title", audit.ogTitle || "Missing"],
      ["OG Description", audit.ogDescription || "Missing"],
      ["OG Image", audit.ogImage || "Missing"],
      ["Twitter Card", audit.twitterCard || "Missing"],
      ["Schema", audit.schemaTypes.join(", ") || "Missing"]
    ]
  };

  const list = createList("meta-list");
  list.append(createDetailFragment(detailMap[seoTab], "meta-item"));
  elements.seoDetailContent.append(list);
}

function createMetricFragment(items) {
  const fragment = document.createDocumentFragment();
  items.forEach(([label, value]) => {
    const metric = document.createElement("div");
    metric.className = "seo-metric";
    const strong = document.createElement("strong");
    const span = document.createElement("span");
    strong.textContent = value;
    span.textContent = label;
    metric.append(strong, span);
    fragment.append(metric);
  });
  return fragment;
}

function createSeoCheckItem(check) {
  const item = document.createElement("div");
  item.className = `seo-item${check.pass ? " is-pass" : ""}`;

  const dot = document.createElement("span");
  dot.className = "seo-dot";

  const text = document.createElement("div");
  const title = document.createElement("strong");
  const detail = document.createElement("small");

  title.textContent = `${check.label}: ${check.detail}`;
  detail.textContent = check.pass ? "Looks good." : check.recommendation;

  text.append(title, detail);
  item.append(dot, text);
  return item;
}

function createStatsGrid(stats) {
  const grid = document.createElement("div");
  grid.className = "seo-stat-grid";
  const fragment = document.createDocumentFragment();

  stats.forEach(([label, value, warning]) => {
    const stat = document.createElement("div");
    stat.className = `seo-stat${warning ? " is-warning" : ""}`;
    const labelNode = document.createElement("span");
    const valueNode = document.createElement("strong");
    labelNode.textContent = label;
    valueNode.textContent = value;
    stat.append(labelNode, valueNode);
    fragment.append(stat);
  });

  grid.append(fragment);
  return grid;
}

function createDetailFragment(items, className) {
  const fragment = document.createDocumentFragment();
  items.forEach(([label, value]) => {
    fragment.append(createDetailItem(label, value, className));
  });
  return fragment;
}

function createList(className) {
  const list = document.createElement("div");
  list.className = className;
  return list;
}

function createDetailItem(label, value, className) {
  const item = document.createElement("div");
  item.className = className;
  const key = document.createElement("strong");
  const detail = document.createElement("span");
  key.textContent = label;
  detail.textContent = value;
  item.append(key, detail);
  return item;
}

function setActiveButton(buttons, activeButton) {
  buttons.forEach((item) => item.classList.toggle("is-active", item === activeButton));
}

async function copySeoAudit() {
  if (!lastSeoAudit) {
    showToast("Run SEO audit first.");
    return;
  }

  const lines = [
    `SEO Score: ${lastSeoAudit.score}/100`,
    `URL: ${lastSeoAudit.url}`,
    `Title: ${lastSeoAudit.title || "Missing"}`,
    `Meta Description: ${lastSeoAudit.description || "Missing"}`,
    `Canonical: ${lastSeoAudit.canonical || "Missing"}`,
    `Robots: ${lastSeoAudit.robots || "Not set"}`,
    `Noindex: ${lastSeoAudit.noindex ? "Yes" : "No"}`,
    `Nofollow: ${lastSeoAudit.nofollow ? "Yes" : "No"}`,
    `Language: ${lastSeoAudit.lang || "Missing"}`,
    `Word Count: ${lastSeoAudit.wordCount}`,
    `H1 Count: ${lastSeoAudit.h1Items.length}`,
    `H2 Count: ${lastSeoAudit.h2Count}`,
    `Heading Count: ${lastSeoAudit.headingCount}`,
    `Heading Level Skips: ${lastSeoAudit.skippedHeadingLevels}`,
    `Images: ${lastSeoAudit.imageCount}`,
    `Images Missing Alt: ${lastSeoAudit.missingAlt}`,
    `Images Missing Title: ${lastSeoAudit.missingTitle}`,
    `Lazy Images: ${lastSeoAudit.lazyImages}`,
    `Links: ${lastSeoAudit.linkCount}`,
    `Internal Links: ${lastSeoAudit.internalLinks}`,
    `External Links: ${lastSeoAudit.externalLinks}`,
    `Vague Links: ${lastSeoAudit.badLinks}`,
    `Schema Types: ${lastSeoAudit.schemaTypes.join(", ") || "Missing"}`,
    `Hreflang Tags: ${lastSeoAudit.hreflangCount}`,
    `Favicon: ${lastSeoAudit.favicon || "Missing"}`,
    `Open Graph Title: ${lastSeoAudit.ogTitle || "Missing"}`,
    `Open Graph Description: ${lastSeoAudit.ogDescription || "Missing"}`,
    `Open Graph Image: ${lastSeoAudit.ogImage || "Missing"}`,
    `Twitter Card: ${lastSeoAudit.twitterCard || "Missing"}`,
    `CSS Files: ${lastSeoAudit.resourceCounts.css}`,
    `JS Files: ${lastSeoAudit.resourceCounts.js}`,
    `Preload Tags: ${lastSeoAudit.resourceCounts.preload}`,
    `Preconnect Tags: ${lastSeoAudit.resourceCounts.preconnect}`,
    "",
    "All Metas:",
    ...(lastSeoAudit.allMetas || []).map((meta) => `${meta.key}: ${meta.value || "No value"}`),
    "",
    "Image Alt Text:",
    ...(lastSeoAudit.imageAlts || []).map((image) => `#${image.index}: ${image.hasAlt ? image.alt : "MISSING"} | ${image.src}`),
    "",
    "Checks:",
    ...lastSeoAudit.checks.map((check) => `${check.pass ? "PASS" : "FIX"} - ${check.label}: ${check.detail}`)
  ];

  await copyText(lines.join("\n"), "SEO audit copied.");
}

async function setColor(hex) {
  selectedColor = normalizeHex(hex);
  const { colorHistory = [] } = await chrome.storage.local.get("colorHistory");
  const nextHistory = [selectedColor, ...colorHistory.filter((color) => color !== selectedColor)].slice(0, 24);

  await chrome.storage.local.set({
    selectedColor,
    colorHistory: nextHistory
  });

  renderColor();
  renderHistory(nextHistory);
}

function renderColor() {
  elements.colorPreview.style.background = selectedColor;
  elements.hexValue.value = selectedColor;
}

function renderHistory(history) {
  elements.swatchList.textContent = "";

  if (history.length === 0) {
    const empty = document.createElement("p");
    empty.className = "eyebrow";
    empty.textContent = "No colors yet.";
    elements.swatchList.append(empty);
    return;
  }

  history.forEach((color) => {
    const swatch = document.createElement("button");
    swatch.className = "swatch";
    swatch.type = "button";
    swatch.title = color;
    swatch.style.background = color;
    swatch.addEventListener("click", () => setColor(color));
    elements.swatchList.append(swatch);
  });
}

async function clearHistory() {
  await chrome.storage.local.set({ colorHistory: [] });
  renderHistory([]);
  showToast("Color history cleared.");
}

async function copyCurrentColor() {
  await copyText(elements.hexValue.value, "Color copied.");
}

async function copyText(text, successMessage) {
  if (!text) {
    showToast("Nothing to copy.");
    return;
  }

  await navigator.clipboard.writeText(text);
  showToast(successMessage);
}

async function clearOcrText() {
  elements.ocrText.value = "";
  await chrome.storage.local.set({ ocrText: "" });
  showToast("OCR text cleared.");
}

async function activateLicense() {
  const response = await chrome.runtime.sendMessage({
    type: "activate-license",
    key: elements.licenseKey.value
  });

  if (!response.ok) {
    showToast(response.error);
    return;
  }

  elements.licenseKey.value = "";
  await refreshEntitlement();
  track("license_activation_success");
  showToast("Paid version activated.");
}

function track(name, params = {}) {
  chrome.runtime.sendMessage({
    type: "track-event",
    name,
    params
  });
}

function isLocked() {
  if (!entitlement?.locked) {
    return false;
  }

  showToast("Trial ended. Activate paid version to continue.");
  return true;
}

function formatColor(hex, format) {
  const rgb = hexToRgb(hex);

  if (format === "rgb") {
    return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
  }

  if (format === "hsl") {
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
  }

  return hex;
}

function normalizeHex(hex) {
  const clean = hex.trim().toUpperCase();
  return clean.startsWith("#") ? clean : `#${clean}`;
}

function hexToRgb(hex) {
  const value = normalizeHex(hex).slice(1);
  const bigint = parseInt(value, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    if (max === g) h = (b - r) / d + 2;
    if (max === b) h = (r - g) / d + 4;

    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return response.blob();
}

function downloadDataUrl(dataUrl, fileName) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  link.click();
}

let toastTimer = null;

function showToast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => {
    elements.toast.classList.remove("is-visible");
  }, 2600);
}
