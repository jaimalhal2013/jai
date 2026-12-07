import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { PDFDocument, PDFName, PDFString } = require("pdf-lib");
const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-annotation-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-annotation-tools.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true },
  }).outputText;
  const helperPath = join(process.cwd(), "lib", ".pdf-annotation-tools-test.cjs");
  await writeFile(helperPath, compiled, "utf8");
  const { removePdfHyperlinks } = createRequire(join(temporaryDirectory, "test.cjs"))(helperPath);

  const document = await PDFDocument.create();
  const page = document.addPage([300, 200]);
  const link = document.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [10, 10, 100, 30], Border: [0, 0, 0],
    A: { Type: "Action", S: "URI", URI: PDFString.of("https://example.com") },
  });
  const note = document.context.obj({
    Type: "Annot", Subtype: "Text", Rect: [20, 40, 40, 60], Contents: PDFString.of("Keep this note"),
  });
  const widget = document.context.obj({
    Type: "Annot", Subtype: "Widget", Rect: [50, 70, 150, 90], FT: "Tx", T: PDFString.of("keepField"),
  });
  page.node.set(PDFName.of("Annots"), document.context.obj([link, note, widget]));
  assert.equal(removePdfHyperlinks(document), 1, "exactly the link annotation should be removed");

  const saved = await PDFDocument.load(await document.save());
  const annotations = saved.getPage(0).node.Annots();
  assert.ok(annotations, "non-link annotations should remain on the page");
  const subtypes = [];
  for (let index = 0; index < annotations.size(); index += 1) {
    const annotation = saved.context.lookup(annotations.get(index));
    subtypes.push(annotation.get(PDFName.of("Subtype")).toString());
  }
  assert.deepEqual(subtypes.sort(), ["/Text", "/Widget"], "notes and form widgets must be preserved");
  assert.equal(removePdfHyperlinks(saved), 0, "running the operation again should be harmless");
  console.log("PDF annotation tests passed: hyperlinks removed; text notes and form widgets preserved.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
  await rm(join(process.cwd(), "lib", ".pdf-annotation-tools-test.cjs"), { force: true });
}
