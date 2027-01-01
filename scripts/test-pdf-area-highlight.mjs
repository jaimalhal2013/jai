import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-area-highlight-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-area-highlight.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-area-highlight.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument } = requireFromTemp("pdf-lib");
  const { addPdfAreaHighlight, validatePdfAreaHighlightRect } = requireFromTemp(modulePath);

  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  const rectangle = [24, 48, 180, 92];
  assert.deepEqual(validatePdfAreaHighlightRect(rectangle, 300, 400), rectangle);
  addPdfAreaHighlight(document, 0, rectangle, "#ffcc00", 0.4);
  const output = await document.save();
  const reopened = await PDFDocument.load(output);
  assert.equal(reopened.getPageCount(), 1);
  assert.ok(reopened.getPage(0).node.Contents(), "area highlight should be written as page graphics content");
  assert.equal(reopened.getPage(0).node.Annots()?.size() || 0, 0, "area highlight is a page graphic, not a text annotation");

  assert.throws(() => addPdfAreaHighlight(document, 5, rectangle), /selected page does not exist/);
  assert.throws(() => addPdfAreaHighlight(document, 0, rectangle, "yellow"), /six-digit highlight color/);
  assert.throws(() => addPdfAreaHighlight(document, 0, rectangle, "#ffffff", 0), /opacity/);
  assert.throws(() => validatePdfAreaHighlightRect([-1, 10, 40, 50], 300, 400), /fit inside/);
  assert.throws(() => validatePdfAreaHighlightRect([10, 10, 10, 50], 300, 400), /positive size/);
  assert.throws(() => validatePdfAreaHighlightRect([10, 10, 40, 50], 0, 400), /dimensions/);
  assert.throws(() => validatePdfAreaHighlightRect([10, 10, Number.NaN, 50], 300, 400), /finite/);

  console.log("PDF area highlight tests passed: bounded vector-area highlights and validation.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
