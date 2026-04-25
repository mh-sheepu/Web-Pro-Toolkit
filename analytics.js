const GA_MEASUREMENT_ID = "G-QQ8V7DN754";
const GA_ENDPOINT = "https://www.google-analytics.com/g/collect";
const GA_CLIENT_ID_KEY = "gaClientId";

async function trackEvent(name, params = {}) {
  try {
    const clientId = await getAnalyticsClientId();
    const query = new URLSearchParams({
      v: "2",
      tid: GA_MEASUREMENT_ID,
      cid: clientId,
      en: sanitizeEventName(name),
      _p: String(Date.now()),
      ul: navigator.language || "en-us"
    });

    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      query.set(`ep.${sanitizeEventName(key)}`, String(value).slice(0, 100));
    });

    await fetch(`${GA_ENDPOINT}?${query.toString()}`, {
      method: "POST",
      mode: "no-cors",
      keepalive: true
    });
  } catch (error) {
    // Analytics must never interrupt extension features.
  }
}

async function getAnalyticsClientId() {
  const existing = await chrome.storage.local.get(GA_CLIENT_ID_KEY);

  if (existing[GA_CLIENT_ID_KEY]) {
    return existing[GA_CLIENT_ID_KEY];
  }

  const clientId = crypto.randomUUID();
  await chrome.storage.local.set({ [GA_CLIENT_ID_KEY]: clientId });
  return clientId;
}

function sanitizeEventName(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "event";
}
