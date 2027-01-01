import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-text-markup-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-text-markup.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-text-markup.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument, PDFName, PDFArray, PDFDict, PDFNumber, PDFString } = requireFromTemp("pdf-lib");
  const { addPdfTextMarkupAnnotation, getPdfTextMarkupGeometry } = requireFromTemp(modulePath);

  const document = await PDFDocument.create();
  const page = document.addPage([300, 400]);
  const item = { str: "Selected PDF text", transform: [12, 0, 0, 12, 72, 300], width: 95, height: 12, size: 12 };
  const expectedGeometry = {
    rect: [72, 297.36, 167, 309.36],
    quadPoints: [72, 309.36, 167, 309.36, 72, 297.36, 167, 297.36],
  };
  assert.deepEqual(getPdfTextMarkupGeometry(item, 300, 400), expectedGeometry);

  addPdfTextMarkupAnnotation(document, 0, item, "highlight", "#fff176", "PDFly QA");
  addPdfTextMarkupAnnotation(document, 0, item, "underline", "#1769aa", "PDFly QA");
  addPdfTextMarkupAnnotation(document, 0, item, "strikeout", "#c62828", "PDFly QA");
  assert.equal(page.node.Annots()?.size(), 3);

  const reopened = await PDFDocument.load(await document.save());
  const annotations = reopened.getPage(0).node.Annots();
  assert.equal(annotations?.size(), 3);
  const subtypes = [];
  for (let index = 0; index < (annotations?.size() || 0); index += 1) {
    const annotation = reopened.context.lookup(annotations.get(index), PDFDict);
    assert.equal(annotation.lookup(PDFName.of("Type"), PDFName).toString(), "/Annot");
    subtypes.push(annotation.lookup(PDFName.of("Subtype"), PDFName).toString());
    const rect = annotation.lookup(PDFName.of("Rect"), PDFArray).asArray().map(value => value.asNumber());
    const quads = annotation.lookup(PDFName.of("QuadPoints"), PDFArray).asArray().map(value => value.asNumber());
    assert.deepEqual(rect, expectedGeometry.rect);
    assert.deepEqual(quads, expectedGeometry.quadPoints);
    assert.equal(annotation.lookup(PDFName.of("Contents"), PDFString).decodeText().includes("Selected PDF text"), true);
    assert.equal(annotation.lookup(PDFName.of("T"), PDFString).decodeText(), "PDFly QA");
    assert.ok(annotation.lookup(PDFName.of("CA"), PDFNumber).asNumber() > 0);
  }
  assert.deepEqual(subtypes.sort(), ["/Highlight", "/StrikeOut", "/Underline"].sort());

  assert.throws(() => addPdfTextMarkupAnnotation(document, 8, item, "highlight"), /page does not exist/);
  assert.throws(() => addPdfTextMarkupAnnotation(document, 0, item, "highlight", "yellow"), /six-digit markup color/);
  assert.throws(() => getPdfTextMarkupGeometry({ str: "bad", transform: [1, 0, 0, 1, 0, 0], width: 0, height: 0 }, 0, 400), /dimensions/);
  assert.throws(() => getPdfTextMarkupGeometry({ str: "missing coordinates" }, 300, 400), /usable text coordinates/);
  assert.throws(() => getPdfTextMarkupGeometry({ transform: [1, 0, 0, 1, 400, 400], width: 20, height: 10 }, 300, 400), /outside the visible page/);

  console.log("PDF text markup tests passed: native highlight, underline and strikeout annotations with verified text geometry.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
