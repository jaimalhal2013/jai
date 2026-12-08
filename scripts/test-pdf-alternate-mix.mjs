import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile("lib/pdf-alternate-mix.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
}).outputText;
const module = { exports: {} };
new Function("module", "exports", compiled)(module, module.exports);
const { buildAlternatePageOrder } = module.exports;
const pairs = (items) => items.map(({ sourceIndex, pageIndex }) => [sourceIndex, pageIndex]);

assert.deepEqual(pairs(buildAlternatePageOrder(3, 2)), [
  [0, 0], [1, 0], [0, 1], [1, 1], [0, 2],
]);
assert.deepEqual(pairs(buildAlternatePageOrder(3, 2, "second")), [
  [1, 0], [0, 0], [1, 1], [0, 1], [0, 2],
]);
assert.deepEqual(pairs(buildAlternatePageOrder(1, 4)), [
  [0, 0], [1, 0], [1, 1], [1, 2], [1, 3],
]);
assert.deepEqual(pairs(buildAlternatePageOrder(4, 1, "second")), [
  [1, 0], [0, 0], [0, 1], [0, 2], [0, 3],
]);
assert.deepEqual(buildAlternatePageOrder(0, 2), [
  { sourceIndex: 1, pageIndex: 0 }, { sourceIndex: 1, pageIndex: 1 },
]);
assert.throws(() => buildAlternatePageOrder(0, 0), /At least one source PDF must contain a page/);
assert.throws(() => buildAlternatePageOrder(-1, 2), /non-negative integers/);
assert.throws(() => buildAlternatePageOrder(1.5, 2), /non-negative integers/);
assert.throws(() => buildAlternatePageOrder(Number.NaN, 1), /non-negative integers/);

console.log("PDF alternate/mix ordering tests passed: both start choices, unequal lengths, empty source and invalid counts.");
