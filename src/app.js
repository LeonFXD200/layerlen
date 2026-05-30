import { PRINTERS, calculateEstimate, formatDuration, parseStl } from "./estimator.js";

const elements = {
  fileInput: document.querySelector("#file-input"),
  dropzone: document.querySelector("#dropzone"),
  dropTitle: document.querySelector("#drop-title"),
  dropCopy: document.querySelector("#drop-copy"),
  printerSelect: document.querySelector("#printer-select"),
  layerHeight: document.querySelector("#layer-height"),
  layerOutput: document.querySelector("#layer-output"),
  fileStatus: document.querySelector("#file-status"),
  estimateTime: document.querySelector("#estimate-time"),
  estimateDetail: document.querySelector("#estimate-detail"),
  modelSize: document.querySelector("#model-size"),
  layerCount: document.querySelector("#layer-count"),
  modelVolume: document.querySelector("#model-volume"),
  printerSpeed: document.querySelector("#printer-speed"),
  canvas: document.querySelector("#model-preview"),
  emptyState: document.querySelector("#empty-state")
};

let currentModel = null;
let currentFile = null;
let rotation = { x: -0.55, y: 0.65 };
let pointer = null;

for (const printer of PRINTERS) {
  const option = document.createElement("option");
  option.value = printer.id;
  option.textContent = printer.name;
  elements.printerSelect.append(option);
}

function selectedPrinter() {
  return PRINTERS.find((printer) => printer.id === elements.printerSelect.value);
}

function formatNumber(number, digits = 1) {
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: digits }).format(number);
}

function updateEstimate() {
  const printer = selectedPrinter();
  const layerHeight = Number(elements.layerHeight.value);
  elements.layerOutput.textContent = `${layerHeight.toFixed(2)} mm`;
  elements.printerSpeed.textContent = `${printer.speed} mm/s`;

  if (!currentModel) return;

  const estimate = calculateEstimate(currentModel, printer, layerHeight);
  const duration = formatDuration(estimate.seconds);
  elements.estimateTime.innerHTML = `${duration.hours}<small>h</small> ${String(duration.minutes).padStart(2, "0")}<small>m</small>`;
  elements.layerCount.textContent = formatNumber(estimate.layers, 0);
  elements.estimateDetail.textContent = estimate.fitsBuildVolume
    ? `Planning estimate for ${printer.name} at ${layerHeight.toFixed(2)} mm layers.`
    : `This model exceeds the ${printer.name} build volume. Try another printer or resize it.`;
  elements.estimateDetail.classList.toggle("warning", !estimate.fitsBuildVolume);
}

function project(vertex, dimensions, width, height) {
  const scale = Math.min(width, height) * 0.58 / Math.max(...dimensions, 1);
  const center = dimensions.map((dimension) => dimension / 2);
  let [x, y, z] = vertex.map((value, axis) => value - currentModel.bounds.min[axis] - center[axis]);

  const cosY = Math.cos(rotation.y);
  const sinY = Math.sin(rotation.y);
  [x, z] = [x * cosY - z * sinY, x * sinY + z * cosY];
  const cosX = Math.cos(rotation.x);
  const sinX = Math.sin(rotation.x);
  [y, z] = [y * cosX - z * sinX, y * sinX + z * cosX];

  return [width / 2 + x * scale, height / 2 - y * scale, z];
}

function drawPreview() {
  if (!currentModel) return;
  const canvas = elements.canvas;
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);

  const maxTriangles = 5500;
  const sampleRate = Math.max(1, Math.ceil(currentModel.triangles.length / maxTriangles));
  const triangles = currentModel.triangles
    .filter((_, index) => index % sampleRate === 0)
    .map((triangle) => triangle.map((vertex) => project(vertex, currentModel.dimensions, width, height)))
    .sort((a, b) => a.reduce((sum, vertex) => sum + vertex[2], 0) - b.reduce((sum, vertex) => sum + vertex[2], 0));

  context.lineWidth = 0.8;
  for (const triangle of triangles) {
    const depth = triangle.reduce((sum, vertex) => sum + vertex[2], 0) / 3;
    const lightness = Math.max(35, Math.min(70, 54 + depth * 0.04));
    context.beginPath();
    context.moveTo(triangle[0][0], triangle[0][1]);
    context.lineTo(triangle[1][0], triangle[1][1]);
    context.lineTo(triangle[2][0], triangle[2][1]);
    context.closePath();
    context.fillStyle = `hsla(168, 70%, ${lightness}%, 0.10)`;
    context.strokeStyle = `hsla(168, 82%, ${lightness}%, 0.44)`;
    context.fill();
    context.stroke();
  }
}

async function loadFile(file) {
  if (!file || !file.name.toLowerCase().endsWith(".stl")) {
    elements.dropCopy.textContent = "Please choose a file ending in .stl";
    elements.dropzone.classList.add("error");
    return;
  }

  elements.dropzone.classList.remove("error");
  elements.dropTitle.textContent = "Reading your model...";
  elements.dropCopy.textContent = "Processing locally in your browser";

  try {
    const model = parseStl(await file.arrayBuffer());
    currentModel = model;
    currentFile = file;
    elements.dropTitle.textContent = file.name;
    elements.dropCopy.textContent = `${formatNumber(file.size / 1024, 0)} KB • ${formatNumber(model.triangleCount, 0)} triangles`;
    elements.fileStatus.textContent = "STL loaded";
    elements.fileStatus.classList.add("ready");
    elements.emptyState.hidden = true;
    elements.modelSize.textContent = model.dimensions.map((value) => formatNumber(value)).join(" × ") + " mm";
    elements.modelVolume.textContent = `${formatNumber(model.volume / 1000, 2)} cm³`;
    updateEstimate();
    drawPreview();
  } catch (error) {
    currentModel = null;
    currentFile = null;
    elements.dropTitle.textContent = "Could not read that STL";
    elements.dropCopy.textContent = error.message;
    elements.dropzone.classList.add("error");
  }
}

elements.fileInput.addEventListener("change", () => loadFile(elements.fileInput.files[0]));
elements.printerSelect.addEventListener("change", updateEstimate);
elements.layerHeight.addEventListener("input", updateEstimate);

for (const event of ["dragenter", "dragover"]) {
  elements.dropzone.addEventListener(event, (dragEvent) => {
    dragEvent.preventDefault();
    elements.dropzone.classList.add("dragging");
  });
}

for (const event of ["dragleave", "drop"]) {
  elements.dropzone.addEventListener(event, (dragEvent) => {
    dragEvent.preventDefault();
    elements.dropzone.classList.remove("dragging");
  });
}

elements.dropzone.addEventListener("drop", (event) => loadFile(event.dataTransfer.files[0]));

elements.canvas.addEventListener("pointerdown", (event) => {
  pointer = { x: event.clientX, y: event.clientY };
  elements.canvas.setPointerCapture(event.pointerId);
});
elements.canvas.addEventListener("pointermove", (event) => {
  if (!pointer || !currentModel) return;
  rotation.y += (event.clientX - pointer.x) * 0.012;
  rotation.x += (event.clientY - pointer.y) * 0.012;
  pointer = { x: event.clientX, y: event.clientY };
  drawPreview();
});
elements.canvas.addEventListener("pointerup", () => { pointer = null; });

updateEstimate();

