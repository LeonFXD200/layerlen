export const PRINTERS = [
  { id: "bambu-a1", name: "Bambu Lab A1", speed: 180, build: [256, 256, 256], efficiency: 0.78 },
  { id: "bambu-p1s", name: "Bambu Lab P1S", speed: 220, build: [256, 256, 256], efficiency: 0.8 },
  { id: "prusa-mk4s", name: "Prusa MK4S", speed: 150, build: [250, 210, 220], efficiency: 0.75 },
  { id: "ender-3-v3", name: "Creality Ender-3 V3", speed: 120, build: [220, 220, 250], efficiency: 0.7 },
  { id: "ender-3-v2", name: "Creality Ender-3 V2", speed: 55, build: [220, 220, 250], efficiency: 0.67 },
  { id: "k1c", name: "Creality K1C", speed: 210, build: [220, 220, 250], efficiency: 0.78 },
  { id: "neptune-4", name: "Elegoo Neptune 4", speed: 160, build: [225, 225, 265], efficiency: 0.72 },
  { id: "sovol-sv06", name: "Sovol SV06", speed: 65, build: [220, 220, 250], efficiency: 0.68 }
];

const triangleVolume = (a, b, c) =>
  (a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0])) /
  6;

const triangleArea = (a, b, c) => {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cross = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0]
  ];
  return Math.hypot(...cross) / 2;
};

function analyzeTriangles(triangles) {
  if (!triangles.length) throw new Error("This STL file does not contain any triangles.");

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let signedVolume = 0;
  let surfaceArea = 0;

  for (const triangle of triangles) {
    const [a, b, c] = triangle;
    signedVolume += triangleVolume(a, b, c);
    surfaceArea += triangleArea(a, b, c);
    for (const vertex of triangle) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], vertex[axis]);
        max[axis] = Math.max(max[axis], vertex[axis]);
      }
    }
  }

  return {
    triangles,
    triangleCount: triangles.length,
    dimensions: max.map((value, index) => value - min[index]),
    volume: Math.abs(signedVolume),
    surfaceArea,
    bounds: { min, max }
  };
}

function parseBinaryStl(buffer) {
  const view = new DataView(buffer);
  const triangleCount = view.getUint32(80, true);
  if (84 + triangleCount * 50 !== buffer.byteLength) {
    throw new Error("The binary STL data is incomplete.");
  }

  const triangles = [];
  let offset = 84;
  for (let index = 0; index < triangleCount; index += 1) {
    offset += 12;
    const triangle = [];
    for (let vertex = 0; vertex < 3; vertex += 1) {
      triangle.push([
        view.getFloat32(offset, true),
        view.getFloat32(offset + 4, true),
        view.getFloat32(offset + 8, true)
      ]);
      offset += 12;
    }
    triangles.push(triangle);
    offset += 2;
  }
  return analyzeTriangles(triangles);
}

function parseAsciiStl(buffer) {
  const text = new TextDecoder().decode(buffer);
  const values = [...text.matchAll(/vertex\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/gi)];
  if (!values.length || values.length % 3 !== 0) {
    throw new Error("This ASCII STL file is malformed.");
  }

  const triangles = [];
  for (let index = 0; index < values.length; index += 3) {
    triangles.push(
      values.slice(index, index + 3).map((match) => match.slice(1).map(Number))
    );
  }
  return analyzeTriangles(triangles);
}

export function parseStl(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 15) {
    throw new Error("This file is too small to be a valid STL.");
  }

  if (buffer.byteLength >= 84) {
    const view = new DataView(buffer);
    const triangleCount = view.getUint32(80, true);
    if (84 + triangleCount * 50 === buffer.byteLength) return parseBinaryStl(buffer);
  }
  return parseAsciiStl(buffer);
}

export function calculateEstimate(model, printer, layerHeight) {
  if (!model || !printer || layerHeight <= 0) return null;

  const nozzleWidth = 0.42;
  const infillRatio = 0.2;
  const wallThickness = 1.2;
  const shellVolume = Math.min(model.volume, model.surfaceArea * wallThickness * 0.45);
  const internalVolume = Math.max(0, model.volume - shellVolume);
  const extrusionVolume = shellVolume + internalVolume * infillRatio;
  const volumetricFlow = printer.speed * nozzleWidth * layerHeight * printer.efficiency;
  const layers = Math.max(1, Math.ceil(model.dimensions[2] / layerHeight));
  const layerTravelSeconds = layers * 2.6;
  const setupSeconds = 240;
  const seconds = Math.max(300, extrusionVolume / volumetricFlow + layerTravelSeconds + setupSeconds);

  return {
    seconds,
    layers,
    extrusionVolume,
    fitsBuildVolume: model.dimensions.every((dimension, index) => dimension <= printer.build[index])
  };
}

export function formatDuration(seconds) {
  const totalMinutes = Math.ceil(seconds / 60);
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60
  };
}

