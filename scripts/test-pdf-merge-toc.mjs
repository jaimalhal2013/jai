import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-merge-toc-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-merge-toc.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-merge-toc.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument, PDFArray, PDFDict, PDFName } = requireFromTemp("pdf-lib");
  const { addMergeContentsPages } = requireFromTemp(modulePath);

  const document = await PDFDocument.create();
  const first = document.addPage([300, 400]);
  first.drawText("FIRST SOURCE PAGE");
  const second = document.addPage([300, 400]);
  second.drawText("SECOND SOURCE PAGE");
  const pageCount = await addMergeContentsPages(document, [
    { title: "First source.pdf", pageIndex: 0 },
    { title: "Second source.pdf", pageIndex: 1 },
  ], 0);

  assert.equal(pageCount, 1);
  assert.equal(document.getPageCount(), 3);
  const contentsPage = document.getPage(0);
  assert.equal(contentsPage.node.Annots()?.size(), 2, "each contents entry should have an internal PDF link");
  const output = await document.save();
  const reopened = await PDFDocument.load(output);
  assert.equal(reopened.getPageCount(), 3, "contents insertion must retain all source pages");
  assert.equal(reopened.getPage(0).node.Annots()?.size(), 2, "internal links should survive serialization");

  const withCover = await PDFDocument.create();
  withCover.addPage([300, 400]);
  withCover.addPage([300, 400]);
  await addMergeContentsPages(withCover, [{ title: "Covered source.pdf", pageIndex: 1 }], 1);
  assert.equal(withCover.getPageCount(), 3, "contents should be inserted after the optional cover");
  const coverContentsLinks = withCover.getPage(1).node.Annots();
  const firstLink = coverContentsLinks?.lookup(0, PDFDict);
  const firstDestination = firstLink?.lookup(PDFName.of("Dest"), PDFArray);
  assert.equal(
    firstDestination?.get(0).toString(),
    withCover.getPage(2).ref.toString(),
    "contents links must keep pointing to the source page after insertion",
  );

  const many = await PDFDocument.create();
  many.addPage([300, 400]);
  const entries = Array.from({ length: 31 }, (_, index) => ({
    title: `Source ${index + 1}.pdf`,
    pageIndex: 0,
  }));
  const tocPages = await addMergeContentsPages(many, entries, 0);
  assert.equal(tocPages, 2, "long contents lists should continue onto another page");
  assert.equal(many.getPageCount(), 3);
  assert.equal(many.getPage(0).node.Annots()?.size(), 30);
  assert.equal(many.getPage(1).node.Annots()?.size(), 1);

  await assert.rejects(
    addMergeContentsPages(many, [{ title: "Missing page", pageIndex: 99 }], 0),
    /page that does not exist/,
  );
  await assert.rejects(
    addMergeContentsPages(many, [{ title: "Bad insertion", pageIndex: 0 }], 99),
    /insertion position is invalid/,
  );

  console.log("PDF merge contents tests passed: linked entries, multi-page contents, source preservation and validation.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
