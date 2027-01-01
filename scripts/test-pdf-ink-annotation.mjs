import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-ink-annotation-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-ink-annotation.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-ink-annotation.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument, PDFName, PDFArray, PDFDict, PDFNumber, PDFString } = requireFromTemp("pdf-lib");
  const { addPdfInkAnnotation, validatePdfInkStroke } = requireFromTemp(modulePath);

  const points = [{ x: 30, y: 40 }, { x: 42, y: 58 }, { x: 64, y: 72 }, { x: 90, y: 75 }];
  assert.deepEqual(validatePdfInkStroke(points, 300, 400, 3), points);

  const document = await PDFDocument.create();
  const page = document.addPage([300, 400]);
  addPdfInkAnnotation(document, 0, points, { color: "#f15b35", width: 3, opacity: 0.8, author: "PDFly QA" });
  assert.equal(page.node.Annots()?.size(), 1, "one freehand gesture should add one Ink annotation");

  const reopened = await PDFDocument.load(await document.save());
  const annotations = reopened.getPage(0).node.Annots();
  assert.equal(annotations?.size(), 1);
  const annotation = reopened.context.lookup(annotations.get(0), PDFDict);
  assert.equal(annotation.lookup(PDFName.of("Subtype"), PDFName).toString(), "/Ink");
  assert.deepEqual(
    annotation.lookup(PDFName.of("Rect"), PDFArray).asArray().map(value => value.asNumber()),
    [28.5, 38.5, 91.5, 76.5],
  );
  const inkList = annotation.lookup(PDFName.of("InkList"), PDFArray);
  assert.equal(inkList.size(), 1);
  assert.deepEqual(inkList.lookup(0, PDFArray).asArray().map(value => value.asNumber()), points.flatMap(point => [point.x, point.y]));
  assert.deepEqual(annotation.lookup(PDFName.of("C"), PDFArray).asArray().map(value => value.asNumber()), [
    241 / 255, 91 / 255, 53 / 255,
  ]);
  assert.equal(annotation.lookup(PDFName.of("CA"), PDFNumber).asNumber(), 0.8);
  assert.equal(annotation.lookup(PDFName.of("BS"), PDFDict).lookup(PDFName.of("W"), PDFNumber).asNumber(), 3);
  assert.equal(annotation.lookup(PDFName.of("Contents"), PDFString).decodeText(), "Freehand drawing");
  assert.equal(annotation.lookup(PDFName.of("T"), PDFString).decodeText(), "PDFly QA");

  assert.throws(() => addPdfInkAnnotation(document, 3, points), /selected PDF page does not exist/);
  const offsetDocument = await PDFDocument.create();
  const offsetPage = offsetDocument.addPage([300, 400]);
  offsetPage.setMediaBox(10, 20, 300, 400);
  addPdfInkAnnotation(offsetDocument, 0, [{ x: 20, y: 30 }, { x: 30, y: 40 }], { width: 2 });
  const offsetAgain = await PDFDocument.load(await offsetDocument.save());
  const offsetAnnotations = offsetAgain.getPage(0).node.Annots();
  assert.ok(offsetAnnotations, "offset page should contain a native Ink annotation");
  const offsetAnnotation = offsetAgain.context.lookup(offsetAnnotations.get(0), PDFDict);
  assert.deepEqual(
    offsetAnnotation.lookup(PDFName.of("Rect"), PDFArray).asArray().map(value => value.asNumber()),
    [19, 29, 31, 41],
    "Ink bounds should respect a non-zero media-box origin",
  );
  assert.deepEqual(
    validatePdfInkStroke([{ x: 10, y: 20 }, { x: 12, y: 22 }], 300, 400, 2, 10, 20),
    [{ x: 10, y: 20 }, { x: 12, y: 22 }],
  );
  assert.throws(() => addPdfInkAnnotation(document, 0, points, { color: "red" }), /six-digit drawing color/);
  assert.throws(() => addPdfInkAnnotation(document, 0, points, { width: 0 }), /Drawing width/);
  assert.throws(() => addPdfInkAnnotation(document, 0, points, { opacity: 2 }), /Drawing opacity/);
  assert.throws(() => validatePdfInkStroke([{ x: 2, y: 2 }], 300, 400), /at least two points/);
  assert.throws(() => validatePdfInkStroke([{ x: 2, y: 2 }, { x: 2, y: 2 }], 300, 400), /longer stroke/);
  assert.throws(() => validatePdfInkStroke([{ x: -1, y: 2 }, { x: 2, y: 4 }], 300, 400), /inside the selected PDF page/);
  assert.throws(() => validatePdfInkStroke([{ x: 2, y: 2 }, { x: Number.NaN, y: 4 }], 300, 400), /finite numbers/);
  assert.throws(() => validatePdfInkStroke(points, 0, 400), /dimensions/);

  console.log("PDF Ink annotation tests passed: editable native freehand strokes, coordinates, color, opacity and validation.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
