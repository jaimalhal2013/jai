import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");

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
  const { replaceNativePdfText, canLocatePdfTextShowOperand } = loadFromTemp(helperPath);

assert.equal(canLocatePdfTextShowOperand("BT /F1 7 Tf [(DOCTORS) -0 ( FEES)] TJ ET", "DOCTORS FEES"), true, "split strings in a TJ array should be recognized");
assert.equal(canLocatePdfTextShowOperand("BT /F1 7 Tf (OTHER) Tj ET", "DOCTORS FEES"), false, "nonmatching text show operands must not be selected");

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
  const formDocument = await PDFDocument.create();
  const formPage = formDocument.addPage([300, 200]);
  const form = formDocument.getForm();
  const radio = form.createRadioGroup("test_radio_group");
  radio.addOptionToPage("Yes", formPage, { x: 30, y: 130, width: 16, height: 16 });
  radio.addOptionToPage("No", formPage, { x: 30, y: 100, width: 16, height: 16 });
  radio.select("No");
  form.updateFieldAppearances();
  const savedForm = await PDFDocument.load(await formDocument.save());
  const savedRadio = savedForm.getForm().getRadioGroup("test_radio_group");
  assert.deepEqual(savedRadio.getOptions(), ["Yes", "No"], "radio choices should survive PDF serialization");
  assert.equal(savedRadio.getSelected(), "No", "selected radio choice should survive PDF serialization");

  const metadataDocument = await PDFDocument.create();
  metadataDocument.addPage([300, 200]);
  const creationDate = new Date("2024-01-02T03:04:05.000Z");
  const modificationDate = new Date("2025-06-07T08:09:10.000Z");
  metadataDocument.setTitle("Metadata round-trip");
  metadataDocument.setAuthor("PDFLY Test");
  metadataDocument.setSubject("Metadata regression");
  metadataDocument.setCreator("PDFLY test harness");
  metadataDocument.setKeywords(["pdf", "metadata", "regression"]);
  metadataDocument.setCreationDate(creationDate);
  metadataDocument.setModificationDate(modificationDate);
  const reopenedMetadata = await PDFDocument.load(await metadataDocument.save(), { updateMetadata: false });
  assert.equal(reopenedMetadata.getTitle(), "Metadata round-trip");
  assert.equal(reopenedMetadata.getAuthor(), "PDFLY Test");
  assert.equal(reopenedMetadata.getSubject(), "Metadata regression");
  assert.equal(reopenedMetadata.getCreator(), "PDFLY test harness");
  assert.ok(reopenedMetadata.getProducer()?.includes("pdf-lib"), "the PDF producer should remain populated after serialization");
  assert.equal(reopenedMetadata.getKeywords(), "pdf metadata regression");
  assert.equal(reopenedMetadata.getCreationDate()?.toISOString(), creationDate.toISOString());
  assert.equal(reopenedMetadata.getModificationDate()?.toISOString(), modificationDate.toISOString());

  console.log("Native PDF tests passed: targeted text replacement, radio-group serialization and metadata round-trip.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
