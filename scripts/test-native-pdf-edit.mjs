import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { PDFArray, PDFDocument, PDFRef, StandardFonts, decodePDFRawStream, rgb } = require("pdf-lib");

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".native-pdf-edit-test-"));
try {
  const helperSource = await readFile(join(process.cwd(), "lib/pdf-native-text-edit.ts"), "utf8");
  const compiled = ts.transpileModule(helperSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2019,
      esModuleInterop: true,
    },
  }).outputText;
  const helperPath = join(temporaryDirectory, "pdf-native-text-edit.cjs");
  await writeFile(helperPath, compiled, "utf8");
  const loadFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { replaceNativePdfText } = loadFromTemp(helperPath);

  const source = await PDFDocument.create();
  const page = source.addPage([595.28, 841.89]);
  const font = await source.embedFont(StandardFonts.Helvetica);
  const size = 7;
  const firstLine = "DOCTORS FEES";
  const neighbour = "Dr. RISHABH RAKESH RAJ";
  const x = 55;
  const y = 780;
  page.drawText(firstLine, { x, y, size, font, color: rgb(0, 0, 0) });
  page.drawText(neighbour, { x: 300, y, size, font, color: rgb(0, 0, 0) });
  page.drawText(firstLine, { x, y: y - 20, size, font, color: rgb(0, 0, 0) });

  const selection = {
    str: firstLine,
    transform: [size, 0, 0, size, x, y],
    width: font.widthOfTextAtSize(firstLine, size),
    height: size,
    fragments: [{
      str: firstLine,
      transform: [size, 0, 0, size, x, y],
      width: font.widthOfTextAtSize(firstLine, size),
      height: size,
      fontName: "Helvetica",
      fontFamily: "sans-serif",
    }],
  };

  const fragmentLeft = "FOLLOW-UP";
  const fragmentRight = "CHARGES";
  const fragmentY = 740;
  const fragmentLeftWidth = font.widthOfTextAtSize(fragmentLeft, size);
  const fragmentRightX = 55 + fragmentLeftWidth + 2.4;
  const fragmentRightWidth = font.widthOfTextAtSize(fragmentRight, size);
  page.drawText(fragmentLeft, { x: 55, y: fragmentY, size, font, color: rgb(0, 0, 0) });
  page.drawText(fragmentRight, { x: fragmentRightX, y: fragmentY, size, font, color: rgb(0, 0, 0) });
  const multiFragmentSelection = {
    str: fragmentLeft + " " + fragmentRight,
    transform: [size, 0, 0, size, 55, fragmentY],
    width: fragmentLeftWidth + 2.4 + fragmentRightWidth,
    height: size,
    fragments: [
      { str: fragmentLeft, transform: [size, 0, 0, size, 55, fragmentY], width: fragmentLeftWidth, height: size, fontName: "Helvetica", fontFamily: "sans-serif" },
      { str: fragmentRight, transform: [size, 0, 0, size, fragmentRightX, fragmentY], width: fragmentRightWidth, height: size, fontName: "Helvetica", fontFamily: "sans-serif" },
    ],
  };

  const reopenedSource = await PDFDocument.load(await source.save());

  // Rewrite the first source line to a legal TJ array with split strings and a kerning adjustment.
  const reopenedPage = reopenedSource.getPage(0);
  const rawContents = reopenedPage.node.normalizedEntries().Contents;
  const contentRefs = rawContents instanceof PDFArray ? rawContents.asArray() : [rawContents];
  let tjFixtureCreated = false;
  for (const entry of contentRefs) {
    if (!(entry instanceof PDFRef)) continue;
    const stream = reopenedSource.context.lookup(entry);
    const decoded = decodePDFRawStream(stream).decode();
    let streamText = Buffer.from(decoded).toString("latin1");
    const original = "(" + firstLine + ") Tj";
    if (!streamText.includes(original)) continue;
    streamText = streamText.replace(original, "[(DOCTORS) -0 ( FEES)] TJ");
    const encoded = new Uint8Array(streamText.length);
    for (let i = 0; i < streamText.length; i++) encoded[i] = streamText.charCodeAt(i) & 255;
    reopenedSource.context.assign(entry, reopenedSource.context.flateStream(encoded));
    tjFixtureCreated = true;
    break;
  }
  assert.equal(tjFixtureCreated, true, "a source text operator should be converted into a TJ-array fixture");

  const result = await replaceNativePdfText(reopenedSource, 0, selection, "CONSULTATION FEES");
  assert.equal(result.ok, true, result.ok ? "" : result.reason);
  const multiResult = await replaceNativePdfText(reopenedSource, 0, multiFragmentSelection, "OUTPATIENT FOLLOW-UP", { align: "center" });
  assert.equal(multiResult.ok, true, multiResult.ok ? "" : multiResult.reason);
  const outputBytes = await reopenedSource.save();

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const parsedTask = pdfjs.getDocument({ data: outputBytes, disableFontFace: true, useSystemFonts: true, isEvalSupported: false });
  const parsed = await parsedTask.promise;
  try {
    const parsedPage = await parsed.getPage(1);
    const textContent = await parsedPage.getTextContent();
    const extracted = textContent.items.map(item => "str" in item ? item.str : "").join(" ");
    assert.equal((extracted.match(/CONSULTATION FEES/g) || []).length, 1, "replacement should appear exactly once");
    assert.equal((extracted.match(/DOCTORS FEES/g) || []).length, 1, "the other duplicate line should remain unchanged");
    assert.ok(extracted.includes(neighbour), "the neighbouring text column should remain unchanged");
    assert.equal((extracted.match(/OUTPATIENT FOLLOW-UP/g) || []).length, 1, "a grouped line made of separate text fragments should become one replacement");
    assert.ok(!extracted.includes(fragmentRight), "the second original fragment should no longer be searchable after replacement");
  } finally {
    await parsed.destroy();
  }
  console.log("Native PDF text replacement test passed: only the targeted line changed.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
