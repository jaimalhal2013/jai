import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile("lib/pdf-split-bookmarks.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
}).outputText;
const module = { exports: {} };
new Function("module", "exports", compiled)(module, module.exports);
const { buildPdfBookmarkSections } = module.exports;
const compact = (sections) => sections.map(({ title, pageIndices }) => [title, pageIndices]);

assert.deepEqual(compact(buildPdfBookmarkSections(8, [
  { page: 0, title: "Chapter 1" },
  { page: 3, title: "Chapter 2" },
  { page: 6, title: "Chapter 3" },
])), [
  ["Chapter 1", [0, 1, 2]],
  ["Chapter 2", [3, 4, 5]],
  ["Chapter 3", [6, 7]],
]);
assert.deepEqual(compact(buildPdfBookmarkSections(7, [
  { page: 2, title: "Chapter A" },
  { page: 5, title: "Chapter B" },
])), [
  ["Introduction", [0, 1]],
  ["Chapter A", [2, 3, 4]],
  ["Chapter B", [5, 6]],
]);
assert.deepEqual(compact(buildPdfBookmarkSections(4, [
  { page: 2, title: "Parent chapter" },
  { page: 2, title: "Nested heading" },
  { page: 3, title: "" },
])), [
  ["Introduction", [0, 1]],
  ["Parent chapter", [2]],
  ["Bookmark", [3]],
]);
assert.deepEqual(compact(buildPdfBookmarkSections(1, [{ page: 0, title: "Only page" }])), [
  ["Only page", [0]],
]);
assert.throws(() => buildPdfBookmarkSections(0, [{ page: 0, title: "Invalid" }]), /positive integer/);
assert.throws(() => buildPdfBookmarkSections(3, [{ page: 3, title: "Out of range" }]), /within the PDF page range/);
assert.throws(() => buildPdfBookmarkSections(3, []), /No usable PDF bookmarks/);

console.log("PDF split-by-bookmarks tests passed: ranges, intro pages, duplicate destinations, fallback titles and validation.");
