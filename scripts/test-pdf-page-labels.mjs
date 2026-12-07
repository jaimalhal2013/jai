import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { PDFDocument, PDFName, PDFNumber, PDFString } = require("pdf-lib");
const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-page-label-test-"));
const helperPath = join(temporaryDirectory, "pdf-page-labels.cjs");
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-page-labels.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true },
  }).outputText;
  await writeFile(helperPath, compiled, "utf8");
  const { setPdfPageLabels } = createRequire(import.meta.url)(helperPath);

  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.addPage([300, 400]);
  document.addPage([300, 400]);
  setPdfPageLabels(document, { style: "r", prefix: "Appendix ", startAt: 4 });

  const saved = await document.save();
  const reopened = await PDFDocument.load(saved);
  const labelsRef = reopened.catalog.get(PDFName.of("PageLabels"));
  assert.ok(labelsRef, "page labels should be stored in the PDF catalog");
  const labels = reopened.context.lookup(labelsRef);
  const numsRef = labels.get(PDFName.of("Nums"));
  const nums = reopened.context.lookup(numsRef);
  assert.equal(nums.size(), 2);
  assert.equal(reopened.context.lookup(nums.get(0)).asNumber(), 0);
  const label = reopened.context.lookup(nums.get(1));
  assert.equal(reopened.context.lookup(label.get(PDFName.of("S"))).toString(), "/r");
  assert.equal(reopened.context.lookup(label.get(PDFName.of("St"))).asNumber(), 4);
  assert.equal(reopened.context.lookup(label.get(PDFName.of("P"))).decodeText(), "Appendix ");

  assert.throws(() => setPdfPageLabels(reopened, { style: "invalid" }), /supported page-label style/);
  assert.throws(() => setPdfPageLabels(reopened, { style: "D", startAt: 0 }), /between 1 and 999999/);
  assert.throws(() => setPdfPageLabels(reopened, { style: "D", prefix: "x".repeat(121) }), /120 characters/);

  setPdfPageLabels(reopened, { style: "A", startAt: 1 });
  const replaced = reopened.context.lookup(reopened.catalog.get(PDFName.of("PageLabels")));
  const replacedNums = reopened.context.lookup(replaced.get(PDFName.of("Nums")));
  const replacedLabel = reopened.context.lookup(replacedNums.get(1));
  assert.equal(reopened.context.lookup(replacedLabel.get(PDFName.of("S"))).toString(), "/A");
  assert.equal(replacedLabel.has(PDFName.of("P")), false);
  console.log("PDF page-label tests passed.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
