const canvas = document.querySelector("#ocrCanvas");
const ctx = canvas.getContext("2d");
const result = document.querySelector("#ocrResult");
const statusText = document.querySelector("#ocrStatus");
const runButton = document.querySelector("#runButton");
const copyButton = document.querySelector("#copyButton");
const clearButton = document.querySelector("#clearButton");
const saveButton = document.querySelector("#saveButton");
const toast = document.querySelector("#toast");

let fileName = "web-pro-live-ocr.txt";
let toastTimer = null;
let imageReady = false;

init();

async function init() {
  runButton.addEventListener("click", runTextDetection);
  copyButton.addEventListener("click", copyText);
  clearButton.addEventListener("click", clearText);
  saveButton.addEventListener("click", saveText);
  runButton.disabled = true;

  const { pendingOcrCapture } = await chrome.storage.session.get("pendingOcrCapture");

  if (!pendingOcrCapture) {
    statusText.textContent = "No capture";
    result.value = "No live OCR capture found. Start OCR again from the extension popup.";
    return;
  }

  fileName = pendingOcrCapture.fileName?.replace(/\.png$/i, ".txt") || fileName;

  try {
    statusText.textContent = "Preparing image";
    const image = await buildBaseImage(pendingOcrCapture);
    canvas.width = image.width;
    canvas.height = image.height;
    ctx.drawImage(image, 0, 0);
    imageReady = true;
    runButton.disabled = false;
    statusText.textContent = "Ready";
    result.value = "Click Run OCR to extract text from this capture.";
  } catch (error) {
    statusText.textContent = "Failed";
    result.value = error.message || "Live OCR failed.";
  }
}

async function buildBaseImage(payload) {
  if (payload.mode === "full" && Array.isArray(payload.segments)) {
    return stitchFullPage(payload);
  }

  const image = await loadImage(payload.dataUrl);

  if (payload.crop) {
    const crop = getImageCropRect(payload.crop, image);
    const cropCanvas = document.createElement("canvas");
    const cropCtx = cropCanvas.getContext("2d");
    cropCanvas.width = crop.width;
    cropCanvas.height = crop.height;
    cropCtx.drawImage(
      image,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      crop.width,
      crop.height
    );
    return loadImage(cropCanvas.toDataURL("image/png"));
  }

  return image;
}

function getImageCropRect(crop, image) {
  if (crop.unit !== "css") {
    return crop;
  }

  const viewportWidth = crop.visualWidth || crop.viewportWidth;
  const viewportHeight = crop.visualHeight || crop.viewportHeight;
  const scaleX = image.width / viewportWidth;
  const scaleY = image.height / viewportHeight;
  const adjustedX = crop.x - (crop.visualOffsetLeft || 0);
  const adjustedY = crop.y - (crop.visualOffsetTop || 0);

  const x = clamp(Math.round(adjustedX * scaleX), 0, image.width - 1);
  const y = clamp(Math.round(adjustedY * scaleY), 0, image.height - 1);
  const width = clamp(Math.round(crop.width * scaleX), 1, image.width - x);
  const height = clamp(Math.round(crop.height * scaleY), 1, image.height - y);

  return {
    x,
    y,
    width,
    height
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

async function stitchFullPage(payload) {
  const { metrics, segments } = payload;
  const dpr = metrics.dpr || 1;
  const width = Math.round(metrics.viewportWidth * dpr);
  const height = Math.round(metrics.pageHeight * dpr);
  const stitchCanvas = document.createElement("canvas");
  const stitchCtx = stitchCanvas.getContext("2d");

  stitchCanvas.width = width;
  stitchCanvas.height = height;

  for (const segment of segments) {
    const image = await loadImage(segment.dataUrl);
    const dy = Math.round(segment.y * dpr);
    const remaining = height - dy;
    const sourceHeight = Math.min(image.height, remaining);
    stitchCtx.drawImage(image, 0, 0, width, sourceHeight, 0, dy, width, sourceHeight);
  }

  return loadImage(stitchCanvas.toDataURL("image/png"));
}

async function runTextDetection() {
  if (!imageReady) {
    showToast("Capture is not ready yet.");
    return;
  }

  runButton.disabled = true;
  statusText.textContent = "Loading OCR engine";
  result.value = "Reading text...";

  try {
    const text = await recognizeWithTesseract(canvas);
    result.value = text || "No readable text found.";
    statusText.textContent = text ? "OCR complete" : "No text found";
    await chrome.storage.local.set({ ocrText: result.value });
    track("live_ocr_completed", { result: text ? "text_found" : "empty" });
  } catch (error) {
    statusText.textContent = "Failed";
    result.value = error.message || "OCR failed.";
  } finally {
    runButton.disabled = false;
  }
}

async function recognizeWithTesseract(imageSource) {
  if (!window.Tesseract?.createWorker) {
    throw new Error("Bundled OCR engine was not loaded.");
  }

  const worker = await Tesseract.createWorker("eng", 1, {
    workerPath: chrome.runtime.getURL("vendor/tesseract/worker.min.js"),
    corePath: chrome.runtime.getURL("vendor/tesseract/core"),
    langPath: chrome.runtime.getURL("vendor/tesseract/lang"),
    workerBlobURL: false,
    gzip: true,
    logger: (message) => {
      if (message.status) {
        const progress = message.progress ? ` ${Math.round(message.progress * 100)}%` : "";
        statusText.textContent = `${message.status}${progress}`;
      }
    }
  });

  try {
    const { data } = await worker.recognize(imageSource);
    return data.text.trim();
  } finally {
    await worker.terminate();
  }
}

async function copyText() {
  if (!result.value) {
    showToast("Nothing to copy.");
    return;
  }

  await navigator.clipboard.writeText(result.value);
  showToast("OCR text copied.");
}

async function clearText() {
  result.value = "";
  statusText.textContent = imageReady ? "Ready" : "Loading";
  await chrome.storage.local.set({ ocrText: "" });
  showToast("OCR text cleared.");
}

function saveText() {
  if (!result.value) {
    showToast("Nothing to save.");
    return;
  }

  const blob = new Blob([result.value], { type: "text/plain" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(link.href);
  showToast("OCR text saved.");
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load OCR image."));
    image.src = src;
  });
}

function track(name, params = {}) {
  chrome.runtime.sendMessage({
    type: "track-event",
    name,
    params
  });
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("is-visible");
  }, 2400);
}
