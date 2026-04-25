const canvas = document.querySelector("#screenshotCanvas");
const ctx = canvas.getContext("2d");
const emptyState = document.querySelector("#emptyState");
const strokeColor = document.querySelector("#strokeColor");
const strokeSize = document.querySelector("#strokeSize");
const strokeSizeValue = document.querySelector("#strokeSizeValue");
const saveButton = document.querySelector("#saveButton");
const undoButton = document.querySelector("#undoButton");
const clearButton = document.querySelector("#clearButton");
const toast = document.querySelector("#toast");

let baseImage = null;
let fileName = "web-pro-screenshot.png";
let activeTool = "rect";
let marks = [];
let draft = null;
let startPoint = null;
let toastTimer = null;

init();

async function init() {
  track("screenshot_editor_loaded");
  bindEvents();

  const { pendingScreenshot } = await chrome.storage.session.get("pendingScreenshot");

  if (!pendingScreenshot) {
    emptyState.textContent = "No screenshot found. Take a new screenshot from the extension.";
    return;
  }

  fileName = pendingScreenshot.fileName || fileName;
  baseImage = await buildBaseImage(pendingScreenshot);
  canvas.width = baseImage.width;
  canvas.height = baseImage.height;
  emptyState.hidden = true;
  render();
}

function bindEvents() {
  document.querySelectorAll("[data-tool]").forEach((button) => {
    button.addEventListener("click", () => {
      activeTool = button.dataset.tool;
      document.querySelectorAll("[data-tool]").forEach((item) => item.classList.remove("is-active"));
      button.classList.add("is-active");
    });
  });

  canvas.addEventListener("pointerdown", startDraw);
  canvas.addEventListener("pointermove", moveDraw);
  canvas.addEventListener("pointerup", endDraw);
  canvas.addEventListener("pointerleave", endDraw);
  undoButton.addEventListener("click", undo);
  clearButton.addEventListener("click", clearMarks);
  saveButton.addEventListener("click", saveImage);
  strokeSize.addEventListener("input", () => {
    strokeSizeValue.value = `${strokeSize.value}px`;
    strokeSizeValue.textContent = `${strokeSize.value}px`;
  });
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
    stitchCtx.drawImage(
      image,
      0,
      0,
      width,
      sourceHeight,
      0,
      dy,
      width,
      sourceHeight
    );
  }

  return loadImage(stitchCanvas.toDataURL("image/png"));
}

function startDraw(event) {
  if (!baseImage) return;
  startPoint = getCanvasPoint(event);
  draft = makeMark(startPoint, startPoint);
  canvas.setPointerCapture(event.pointerId);
}

function moveDraw(event) {
  if (!startPoint) return;
  draft = makeMark(startPoint, getCanvasPoint(event));
  render();
}

function endDraw(event) {
  if (!startPoint || !draft) return;

  const endPoint = getCanvasPoint(event);
  const mark = makeMark(startPoint, endPoint);
  startPoint = null;
  draft = null;

  if (Math.abs(mark.x2 - mark.x1) < 4 && Math.abs(mark.y2 - mark.y1) < 4) {
    render();
    return;
  }

  marks.push(mark);
  render();
}

function makeMark(from, to) {
  return {
    tool: activeTool,
    color: strokeColor.value,
    size: Number(strokeSize.value),
    x1: from.x,
    y1: from.y,
    x2: to.x,
    y2: to.y
  };
}

function render() {
  if (!baseImage) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(baseImage, 0, 0);
  marks.forEach(drawMark);

  if (draft) {
    drawMark(draft);
  }
}

function drawMark(mark) {
  const x = Math.min(mark.x1, mark.x2);
  const y = Math.min(mark.y1, mark.y2);
  const width = Math.abs(mark.x2 - mark.x1);
  const height = Math.abs(mark.y2 - mark.y1);

  ctx.save();
  ctx.strokeStyle = mark.color;
  ctx.lineWidth = mark.size || 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (mark.tool === "circle") {
    ctx.beginPath();
    ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (mark.tool === "line") {
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  } else {
    ctx.strokeRect(x, y, width, height);
  }

  ctx.restore();
}

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.round((event.clientX - rect.left) * (canvas.width / rect.width)),
    y: Math.round((event.clientY - rect.top) * (canvas.height / rect.height))
  };
}

function undo() {
  marks.pop();
  render();
}

function clearMarks() {
  marks = [];
  render();
}

function saveImage() {
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = fileName;
  link.click();
  track("screenshot_saved", { marks: marks.length });
  showToast("Screenshot saved.");
}

function track(name, params = {}) {
  chrome.runtime.sendMessage({
    type: "track-event",
    name,
    params
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load screenshot image."));
    image.src = src;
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
