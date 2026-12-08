import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-split-size-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-split-size.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-split-size.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument, StandardFonts } = requireFromTemp("pdf-lib");
  const { buildPdfSizeGroups } = requireFromTemp(modulePath);

  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const first = document.addPage([300, 400]);
  first.drawText("FIRST PAGE CONTENT", { x: 20, y: 350, font, size: 14 });
  const second = document.addPage([300, 400]);
  second.drawText("SECOND PAGE CONTENT WITH DIFFERENT LENGTH", { x: 20, y: 350, font, size: 14 });
  const third = document.addPage([300, 400]);
  third.drawText("THIRD PAGE CONTENT", { x: 20, y: 350, font, size: 14 });

  const singlePageSizes = [];
  for (let pageIndex = 0; pageIndex < document.getPageCount(); pageIndex++) {
    const singlePage = await PDFDocument.create();
    (await singlePage.copyPages(document, [pageIndex])).forEach(page => singlePage.addPage(page));
    singlePageSizes.push((await singlePage.save()).byteLength);
  }
  const sizeLimit = Math.max(...singlePageSizes) + 16;
  const progress = [];
  const groups = await buildPdfSizeGroups(document, sizeLimit, (done, total) => progress.push([done, total]));
  assert.deepEqual(groups.flat(), [0, 1, 2], "all source pages should appear exactly once and in order");
  assert.ok(groups.length > 1, "the tight target should split the source into multiple outputs");
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]], "progress should report each measured source page");

  for (const group of groups) {
    const output = await PDFDocument.create();
    (await output.copyPages(document, group)).forEach(page => output.addPage(page));
    assert.ok((await output.save()).byteLength <= sizeLimit, "every emitted group should stay within the byte target");
  }

  await assert.rejects(
    buildPdfSizeGroups(document, 1),
    /alone requires .* exceeds the selected 1-byte limit/,
    "a page that cannot fit must fail instead of silently creating an oversized part",
  );
  await assert.rejects(buildPdfSizeGroups(document, 0), /positive number of bytes/);
  await assert.rejects(buildPdfSizeGroups(await PDFDocument.create(), 100), /does not contain any pages/);

  console.log("PDF split-size tests passed: contiguous grouping, serialized size limits, progress and oversized-page rejection.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
