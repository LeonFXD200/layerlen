import test from "node:test";
import assert from "node:assert/strict";
import { PRINTERS, calculateEstimate, formatDuration, parseStl } from "../src/estimator.js";

const tetrahedron = `solid tetrahedron
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 0 10 0
    vertex 10 0 0
  endloop
endfacet
facet normal 0 -1 0
  outer loop
    vertex 0 0 0
    vertex 10 0 0
    vertex 0 0 10
  endloop
endfacet
facet normal -1 0 0
  outer loop
    vertex 0 0 0
    vertex 0 0 10
    vertex 0 10 0
  endloop
endfacet
facet normal 1 1 1
  outer loop
    vertex 10 0 0
    vertex 0 10 0
    vertex 0 0 10
  endloop
endfacet
endsolid tetrahedron`;

test("parses an ASCII STL and measures its dimensions", () => {
  const buffer = new TextEncoder().encode(tetrahedron).buffer;
  const model = parseStl(buffer);
  assert.equal(model.triangleCount, 4);
  assert.deepEqual(model.dimensions, [10, 10, 10]);
  assert.ok(Math.abs(model.volume - 1000 / 6) < 0.001);
});

test("lower layer height produces more layers and a longer estimate", () => {
  const model = parseStl(new TextEncoder().encode(tetrahedron).buffer);
  const printer = PRINTERS[0];
  const fine = calculateEstimate(model, printer, 0.08);
  const draft = calculateEstimate(model, printer, 0.32);
  assert.ok(fine.layers > draft.layers);
  assert.ok(fine.seconds > draft.seconds);
});

test("reports whether the model fits a printer build volume", () => {
  const printer = PRINTERS[0];
  const model = { dimensions: [300, 20, 20], volume: 12000, surfaceArea: 5000 };
  assert.equal(calculateEstimate(model, printer, 0.2).fitsBuildVolume, false);
});

test("formats duration into hours and minutes", () => {
  assert.deepEqual(formatDuration(7380), { hours: 2, minutes: 3 });
});

