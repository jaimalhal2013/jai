import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile("lib/pdf-compare.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
}).outputText;
const module = { exports: {} };
new Function("module", "exports", compiled)(module, module.exports);
const { comparePdfPixelBuffers } = module.exports;

const identicalA = new Uint8ClampedArray([
  100, 50, 0, 255,
  255, 255, 255, 255,
]);
const identical = comparePdfPixelBuffers(identicalA, new Uint8ClampedArray(identicalA));
assert.equal(identical.changedPixels, 0);
assert.equal(identical.totalPixels, 2);
assert.equal(identical.changedPercentage, 0);
assert.deepEqual(Array.from(identical.pixels), [
  50, 50, 50, 70,
  255, 255, 255, 70,
]);

const thresholdA = new Uint8ClampedArray([
  0, 0, 0, 255,
  0, 0, 0, 255,
  10, 20, 30, 255,
]);
const thresholdB = new Uint8ClampedArray([
  36, 0, 0, 255,
  37, 0, 0, 255,
  10, 20, 67, 255,
]);
const threshold = comparePdfPixelBuffers(thresholdA, thresholdB, 36);
assert.equal(threshold.changedPixels, 2, "differences equal to the threshold should not count; greater values should");
assert.equal(threshold.totalPixels, 3);
assert.ok(Math.abs(threshold.changedPercentage - 200 / 3) < 1e-9, "changed percentage should be accurate within floating-point precision");
assert.deepEqual(Array.from(threshold.pixels), [
  0, 0, 0, 70,
  220, 35, 55, 210,
  220, 35, 55, 210,
]);

const alphaOnlyDifference = comparePdfPixelBuffers(
  new Uint8ClampedArray([40, 80, 120, 0]),
  new Uint8ClampedArray([40, 80, 120, 255]),
);
assert.equal(alphaOnlyDifference.changedPixels, 0, "the comparison uses visible RGB differences rather than alpha-channel changes");

assert.throws(() => comparePdfPixelBuffers(new Uint8ClampedArray([0, 0, 0, 0]), new Uint8ClampedArray([0, 0, 0])), /equal lengths/);
assert.throws(() => comparePdfPixelBuffers(new Uint8ClampedArray([0, 0, 0]), new Uint8ClampedArray([0, 0, 0])), /complete RGBA pixels/);
assert.throws(() => comparePdfPixelBuffers(new Uint8ClampedArray(), new Uint8ClampedArray()), /complete RGBA pixels/);
assert.throws(() => comparePdfPixelBuffers(new Uint8ClampedArray([0, 0, 0, 0]), new Uint8ClampedArray([0, 0, 0, 0]), -1), /between 0 and 255/);
assert.throws(() => comparePdfPixelBuffers(new Uint8ClampedArray([0, 0, 0, 0]), new Uint8ClampedArray([0, 0, 0, 0]), Number.NaN), /between 0 and 255/);

console.log("PDF compare tests passed: identical images, changed pixels, threshold boundary, alpha-only differences, metrics and validation.");
