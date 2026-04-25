chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "page-info") {
    sendResponse({
      title: document.title,
      url: location.href,
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio
    });
    return true;
  }

  if (message?.type === "start-area-selection") {
    startAreaSelection().then(sendResponse);
    return true;
  }

  if (message?.type === "seo-audit") {
    sendResponse(runSeoAudit());
    return true;
  }

  return false;
});

function runSeoAudit() {
  const title = document.title.trim();
  const description = getMeta("description");
  const canonical = document.querySelector('link[rel="canonical"]')?.href || "";
  const robots = getMeta("robots");
  const noindex = /\bnoindex\b/i.test(robots);
  const nofollow = /\bnofollow\b/i.test(robots);
  const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "";
  const lang = document.documentElement.lang || "";
  const h1Items = [...document.querySelectorAll("h1")].map((item) => item.textContent.trim()).filter(Boolean);
  const h2Items = [...document.querySelectorAll("h2")].map((item) => item.textContent.trim()).filter(Boolean);
  const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((heading) => ({
    level: Number(heading.tagName.slice(1)),
    text: heading.textContent.trim()
  }));
  const skippedHeadingLevels = countSkippedHeadingLevels(headings);
  const images = [...document.images];
  const missingAlt = images.filter((image) => !image.getAttribute("alt")?.trim()).length;
  const missingTitle = images.filter((image) => !image.getAttribute("title")?.trim()).length;
  const lazyImages = images.filter((image) => image.loading === "lazy").length;
  const imageAlts = getImageAlts(images);
  const links = [...document.links];
  const internalLinks = links.filter((link) => link.hostname === location.hostname).length;
  const externalLinks = links.length - internalLinks;
  const descriptiveLinks = links.filter((link) => isDescriptiveLink(link.textContent)).length;
  const badLinks = links.length - descriptiveLinks;
  const wordCount = getVisibleWordCount();
  const jsonLdItems = [...document.querySelectorAll('script[type="application/ld+json"]')];
  const schemaTypes = getSchemaTypes(jsonLdItems);
  const hreflangItems = [...document.querySelectorAll('link[rel="alternate"][hreflang]')];
  const favicon = document.querySelector('link[rel~="icon"]')?.href || "";
  const ogTitle = getMeta("og:title", "property");
  const ogDescription = getMeta("og:description", "property");
  const ogImage = getMeta("og:image", "property");
  const twitterCard = getMeta("twitter:card");
  const twitterTitle = getMeta("twitter:title");
  const twitterDescription = getMeta("twitter:description");
  const twitterImage = getMeta("twitter:image");
  const resourceCounts = getResourceCounts();
  const allMetas = getAllMetas();

  const checks = [
    makeCheck("Title", title.length >= 30 && title.length <= 60, `${title.length} characters`, "Aim for 30-60 characters."),
    makeCheck("Meta description", description.length >= 120 && description.length <= 160, `${description.length} characters`, "Aim for 120-160 characters."),
    makeCheck("One H1", h1Items.length === 1, `${h1Items.length} found`, "Use exactly one clear H1."),
    makeCheck("Heading order", skippedHeadingLevels === 0, `${skippedHeadingLevels} skips`, "Do not skip heading levels such as H2 to H4."),
    makeCheck("Canonical", Boolean(canonical), canonical ? "Found" : "Missing", "Add a canonical URL."),
    makeCheck("Indexable", !noindex, noindex ? "Noindex found" : "Index allowed", "Remove noindex from pages that should rank."),
    makeCheck("Viewport", Boolean(viewport), viewport ? "Found" : "Missing", "Add a mobile viewport tag."),
    makeCheck("Language", Boolean(lang), lang || "Missing", "Add an html lang attribute."),
    makeCheck("Content length", wordCount >= 300, `${wordCount} words`, "Add more useful body content."),
    makeCheck("Image alt text", missingAlt === 0, `${missingAlt} missing of ${images.length}`, "Add descriptive alt text."),
    makeCheck("Lazy images", images.length === 0 || lazyImages > 0, `${lazyImages} lazy of ${images.length}`, "Lazy-load below-the-fold images."),
    makeCheck("Descriptive links", badLinks === 0, `${badLinks} vague of ${links.length}`, "Avoid link text like click here or read more."),
    makeCheck("Open Graph", Boolean(ogTitle && ogDescription && ogImage), ogImage ? "Partial/complete" : "Missing image", "Add og:title, og:description, and og:image."),
    makeCheck("Twitter tags", Boolean(twitterCard || twitterTitle || twitterDescription || twitterImage), twitterCard || "Missing", "Add Twitter/X card metadata."),
    makeCheck("Schema", schemaTypes.length > 0, schemaTypes.join(", ") || "Missing", "Add JSON-LD structured data."),
    makeCheck("Favicon", Boolean(favicon), favicon ? "Found" : "Missing", "Add a favicon for brand trust."),
    makeCheck("CSS files", resourceCounts.css <= 8, `${resourceCounts.css} stylesheets`, "Reduce or combine excessive CSS files."),
    makeCheck("JS files", resourceCounts.js <= 15, `${resourceCounts.js} scripts`, "Reduce unnecessary JavaScript.")
  ];

  const passed = checks.filter((check) => check.pass).length;

  return {
    ok: true,
    url: location.href,
    title,
    description,
    canonical,
    robots,
    noindex,
    nofollow,
    viewport,
    lang,
    h1Items,
    h2Items,
    h2Count: h2Items.length,
    headingCount: headings.length,
    skippedHeadingLevels,
    wordCount,
    imageCount: images.length,
    missingAlt,
    missingTitle,
    lazyImages,
    imageAlts,
    linkCount: links.length,
    internalLinks,
    externalLinks,
    badLinks,
    schemaTypes,
    hreflangCount: hreflangItems.length,
    favicon,
    ogTitle,
    ogDescription,
    ogImage,
    twitterCard,
    twitterTitle,
    twitterDescription,
    twitterImage,
    resourceCounts,
    allMetas,
    checks,
    score: Math.round((passed / checks.length) * 100)
  };
}

function getMeta(name, attribute = "name") {
  return document.querySelector(`meta[${attribute}="${CSS.escape(name)}"]`)?.getAttribute("content")?.trim() || "";
}

function makeCheck(label, pass, detail, recommendation) {
  return {
    label,
    pass,
    detail,
    recommendation
  };
}

function getVisibleWordCount() {
  const clone = document.body.cloneNode(true);
  clone.querySelectorAll("script,style,noscript,svg,canvas").forEach((node) => node.remove());
  const text = clone.textContent.replace(/\s+/g, " ").trim();
  return text ? text.split(" ").filter((word) => word.length > 1).length : 0;
}

function countSkippedHeadingLevels(headings) {
  let skips = 0;
  let previous = 0;

  headings.forEach((heading) => {
    if (previous && heading.level > previous + 1) {
      skips += 1;
    }
    previous = heading.level;
  });

  return skips;
}

function isDescriptiveLink(text) {
  const normalized = text.replace(/\s+/g, " ").trim().toLowerCase();
  if (!normalized) return false;
  return !/^(click here|here|read more|learn more|more|link|this)$/i.test(normalized);
}

function getSchemaTypes(jsonLdItems) {
  const types = new Set();

  jsonLdItems.forEach((item) => {
    try {
      collectSchemaTypes(JSON.parse(item.textContent), types);
    } catch (error) {
      types.add("Invalid JSON-LD");
    }
  });

  return [...types].slice(0, 8);
}

function collectSchemaTypes(value, types) {
  if (!value || typeof value !== "object") return;

  if (Array.isArray(value)) {
    value.forEach((item) => collectSchemaTypes(item, types));
    return;
  }

  if (value["@type"]) {
    const type = Array.isArray(value["@type"]) ? value["@type"].join("/") : value["@type"];
    types.add(type);
  }

  if (value["@graph"]) {
    collectSchemaTypes(value["@graph"], types);
  }
}

function getResourceCounts() {
  return {
    css: document.querySelectorAll('link[rel="stylesheet"]').length,
    js: document.scripts.length,
    preload: document.querySelectorAll('link[rel="preload"]').length,
    preconnect: document.querySelectorAll('link[rel="preconnect"]').length
  };
}

function getAllMetas() {
  return [...document.querySelectorAll("meta")].map((meta) => {
    const key = meta.getAttribute("name")
      || meta.getAttribute("property")
      || meta.getAttribute("http-equiv")
      || meta.getAttribute("charset")
      || "meta";

    const value = meta.getAttribute("content")
      || meta.getAttribute("charset")
      || "";

    return {
      key: key.trim().toUpperCase(),
      value: value.trim()
    };
  }).filter((meta) => meta.key || meta.value);
}

function getImageAlts(images) {
  return images.map((image, index) => ({
    index: index + 1,
    src: image.currentSrc || image.src || "",
    alt: image.getAttribute("alt") || "",
    title: image.getAttribute("title") || "",
    hasAlt: Boolean(image.getAttribute("alt")?.trim()),
    hasTitle: Boolean(image.getAttribute("title")?.trim()),
    width: image.naturalWidth || image.width || 0,
    height: image.naturalHeight || image.height || 0
  }));
}

function startAreaSelection() {
  return new Promise((resolve) => {
    const existing = document.querySelector("[data-web-pro-selection]");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    const box = document.createElement("div");
    const hint = document.createElement("div");

    overlay.dataset.webProSelection = "true";
    overlay.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:2147483647",
      "cursor:crosshair",
      "background:rgba(15,23,42,.22)"
    ].join(";");

    box.style.cssText = [
      "position:fixed",
      "border:2px solid #2563eb",
      "background:rgba(37,99,235,.14)",
      "box-shadow:0 0 0 9999px rgba(15,23,42,.28)",
      "display:none"
    ].join(";");

    hint.textContent = "Drag to select screenshot area. Esc to cancel.";
    hint.style.cssText = [
      "position:fixed",
      "top:18px",
      "left:50%",
      "transform:translateX(-50%)",
      "padding:10px 12px",
      "border-radius:8px",
      "background:#101827",
      "color:#fff",
      "font:600 13px system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif"
    ].join(";");

    overlay.append(box, hint);
    document.documentElement.append(overlay);

    let startX = 0;
    let startY = 0;
    let currentX = 0;
    let currentY = 0;
    let isDragging = false;

    const cleanup = () => {
      window.removeEventListener("keydown", onKeyDown, true);
      overlay.remove();
    };

    const draw = () => {
      const left = Math.min(startX, currentX);
      const top = Math.min(startY, currentY);
      const width = Math.abs(currentX - startX);
      const height = Math.abs(currentY - startY);
      box.style.display = "block";
      box.style.left = `${left}px`;
      box.style.top = `${top}px`;
      box.style.width = `${width}px`;
      box.style.height = `${height}px`;
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        cleanup();
        resolve({ ok: false, error: "Selection cancelled." });
      }
    };

    overlay.addEventListener("mousedown", (event) => {
      event.preventDefault();
      isDragging = true;
      startX = event.clientX;
      startY = event.clientY;
      currentX = event.clientX;
      currentY = event.clientY;
      draw();
    });

    overlay.addEventListener("mousemove", (event) => {
      if (!isDragging) return;
      currentX = event.clientX;
      currentY = event.clientY;
      draw();
    });

    overlay.addEventListener("mouseup", () => {
      if (!isDragging) return;
      isDragging = false;

      const left = Math.min(startX, currentX);
      const top = Math.min(startY, currentY);
      const width = Math.abs(currentX - startX);
      const height = Math.abs(currentY - startY);

      cleanup();

      if (width < 8 || height < 8) {
        resolve({ ok: false, error: "Selection was too small." });
        return;
      }

      resolve({
        ok: true,
        rect: {
          x: Math.round(left),
          y: Math.round(top),
          width: Math.round(width),
          height: Math.round(height),
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          devicePixelRatio: window.devicePixelRatio || 1,
          unit: "css"
        }
      });
    });

    window.addEventListener("keydown", onKeyDown, true);
  });
}
