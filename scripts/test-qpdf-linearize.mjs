import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";
import { PDFDocument, StandardFonts } from "pdf-lib";
import createModule from "@soulehshaikh99/qpdf-wasm";

async function extractFirstPageText(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes, disableFontFace: true, useSystemFonts: true, isEvalSupported: false });
  const document = await task.promise;
  try {
    const page = await document.getPage(1);
    const content = await page.getTextContent();
    return content.items.map(item => "str" in item ? item.str : "").join(" ");
  } finally {
    await document.destroy();
  }
}

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".qpdf-linearize-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/qpdf-linearize.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "qpdf-linearize.mjs");
  await writeFile(modulePath, compiled, "utf8");
  const { hasLinearizationDictionary } = await import(pathToFileURL(modulePath).href);

  const linearized = new TextEncoder().encode("%PDF-1.7\n%binary\n1 0 obj\n<< /Linearized 1 /L 1234 >>");
  const ordinary = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>");
  assert.equal(hasLinearizationDictionary(linearized), true, "a linearization dictionary near the file header should be detected");
  assert.equal(hasLinearizationDictionary(ordinary), false, "ordinary PDFs should not be reported as linearized");
  assert.equal(hasLinearizationDictionary(new Uint8Array()), false, "empty output must fail verification");

  const sourcePdf = await PDFDocument.create();
  const page = sourcePdf.addPage([612, 792]);
  page.drawText("QPDF WEB OPTIMIZATION REGRESSION", {
    x: 48, y: 720, size: 16, font: await sourcePdf.embedFont(StandardFonts.Helvetica),
  });
  const qpdf = await createModule({ noInitialRun: true });
  try {
    qpdf.FS.writeFile("/input.pdf", new Uint8Array(await sourcePdf.save()));
    const exitCode = qpdf.callMain([
      "/input.pdf", "--object-streams=generate", "--compress-streams=y",
      "--recompress-flate", "--linearize", "/output.pdf",
    ]);
    assert.ok(exitCode === 0 || exitCode === 3, `qpdf should complete with success or warnings, received ${exitCode}`);
    const output = qpdf.FS.readFile("/output.pdf").slice();
    assert.equal(hasLinearizationDictionary(output), true, "QPDF output should contain a linearization dictionary");
    const reopened = await PDFDocument.load(output);
    assert.equal(reopened.getPageCount(), 1, "QPDF should preserve the source page count");
    assert.equal(reopened.getPage(0).getWidth(), 612, "QPDF should preserve page dimensions");
    assert.ok((await extractFirstPageText(output)).includes("QPDF WEB OPTIMIZATION REGRESSION"), "QPDF linearization should preserve selectable text");
    const checkCode = qpdf.callMain(["--check", "/output.pdf"]);
    assert.ok(checkCode === 0 || checkCode === 3, "QPDF should structurally validate its linearized output");

    const compressionCode = qpdf.callMain([
      "/input.pdf", "--object-streams=generate", "--compress-streams=y",
      "--recompress-flate", "--compression-level=9", "--optimize-images",
      "--jpeg-quality=62", "/compressed.pdf",
    ]);
    assert.ok(compressionCode === 0 || compressionCode === 3, `qpdf content-preserving compression should succeed, received ${compressionCode}`);
    const compressed = qpdf.FS.readFile("/compressed.pdf").slice();
    assert.equal(hasLinearizationDictionary(compressed), false, "ordinary content-preserving compression should not require linearization");
    const reopenedCompressed = await PDFDocument.load(compressed);
    assert.equal(reopenedCompressed.getPageCount(), 1, "content-preserving compression should retain page count");
    assert.equal(reopenedCompressed.getPage(0).getWidth(), 612, "content-preserving compression should retain page dimensions");
    assert.ok((await extractFirstPageText(compressed)).includes("QPDF WEB OPTIMIZATION REGRESSION"), "content-preserving compression should retain selectable text");
    const compressedCheckCode = qpdf.callMain(["--check", "/compressed.pdf"]);
    assert.ok(compressedCheckCode === 0 || compressedCheckCode === 3, "QPDF should structurally validate its compressed output");
    qpdf.FS.unlink("/compressed.pdf");
    qpdf.FS.unlink("/output.pdf");
    qpdf.FS.unlink("/input.pdf");
  } finally {
    try { qpdf.FS.unlink("/compressed.pdf"); } catch {}
    try { qpdf.FS.unlink("/output.pdf"); } catch {}
    try { qpdf.FS.unlink("/input.pdf"); } catch {}
  }

  console.log("QPDF linearization tests passed: header verification plus real WASM linearization and content-preserving compression round trips.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
