import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { PDFDocument, PDFName } = require("pdf-lib");
const directory = await mkdtemp(join(process.cwd(), ".pdf-comment-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-comment-tools.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true },
  }).outputText;
  const helper = join(directory, "pdf-comment-tools.cjs");
  await writeFile(helper, compiled, "utf8");
  const { addPdfComment } = createRequire(import.meta.url)(helper);

  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.addPage([300, 400]);
  addPdfComment(document, { pageIndex: 1, x: 40, y: 60, text: "Review this paragraph.", author: "Reviewer" });
  const saved = await document.save();
  const reopened = await PDFDocument.load(saved);
  const page = reopened.getPage(1);
  const annots = reopened.context.lookup(page.node.get(PDFName.of("Annots")));
  assert.equal(annots.size(), 1);
  const annotation = reopened.context.lookup(annots.get(0));
  assert.equal(reopened.context.lookup(annotation.get(PDFName.of("Subtype"))).toString(), "/Text");
  assert.equal(reopened.context.lookup(annotation.get(PDFName.of("Name"))).toString(), "/Note");
  assert.equal(reopened.context.lookup(annotation.get(PDFName.of("Contents"))).decodeText(), "Review this paragraph.");
  assert.equal(reopened.context.lookup(annotation.get(PDFName.of("T"))).decodeText(), "Reviewer");
  assert.equal(reopened.context.lookup(annotation.get(PDFName.of("F"))).asNumber(), 4);

  assert.throws(() => addPdfComment(reopened, { pageIndex: 2, x: 20, y: 20, text: "Invalid page" }), /page that exists/);
  assert.throws(() => addPdfComment(reopened, { pageIndex: 0, x: -1, y: 20, text: "Outside" }), /fully inside/);
  assert.throws(() => addPdfComment(reopened, { pageIndex: 0, x: 20, y: 20, text: " " }), /Enter a comment/);
  assert.throws(() => addPdfComment(reopened, { pageIndex: 0, x: 20, y: 20, text: "x".repeat(4001) }), /4000 characters/);
  console.log("PDF comment tests passed.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
