import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { PDFDocument, PDFName, StandardFonts, rgb } = require("pdf-lib");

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
  const guardedSource = await PDFDocument.create();
  const guardedPage = guardedSource.addPage([300, 200]);
  const guardedFont = await guardedSource.embedFont(StandardFonts.Helvetica);
  const guardedText = "ENCODING GUARD";
  guardedPage.drawText(guardedText, { x: 24, y: 120, size: 12, font: guardedFont });
  const guardedDocument = await PDFDocument.load(await guardedSource.save());
  const guardedResources = guardedDocument.getPage(0).node.normalizedEntries().Resources;
  const guardedFonts = guardedDocument.context.lookup(guardedResources.get(PDFName.of("Font")));
  for (const key of guardedFonts.keys()) {
    const fontDictionary = guardedDocument.context.lookup(guardedFonts.get(key));
    if (fontDictionary.get(PDFName.of("BaseFont"))?.toString() === "/Helvetica") {
      fontDictionary.delete(PDFName.of("Encoding"));
    }
  }
  const guardedSelection = {
    str: guardedText,
    transform: [12, 0, 0, 12, 24, 120],
    width: guardedFont.widthOfTextAtSize(guardedText, 12),
    height: 12,
  };
  const guardedResult = await replaceNativePdfText(guardedDocument, 0, guardedSelection, "SHOULD NOT REWRITE");
  assert.equal(guardedResult.ok, false, "a Type1 font without an explicit WinAnsi encoding must not be treated as WinAnsi");
  const guardedBytes = await guardedDocument.save();
  const guardedTask = pdfjs.getDocument({ data: guardedBytes, disableFontFace: true, useSystemFonts: true, isEvalSupported: false });
  const guardedParsed = await guardedTask.promise;
  try {
    const guardedContent = await (await guardedParsed.getPage(1)).getTextContent();
    const guardedExtracted = guardedContent.items.map(item => "str" in item ? item.str : "").join(" ");
    assert.ok(guardedExtracted.includes(guardedText), "unsupported font encoding must leave original text unchanged");
    assert.ok(!guardedExtracted.includes("SHOULD NOT REWRITE"), "unsupported font encoding must not insert replacement text");
  } finally {
    await guardedParsed.destroy();
  }

  const formDocument = await PDFDocument.create();
  const formPage = formDocument.addPage([300, 200]);
  const form = formDocument.getForm();
  const textField = form.createTextField("test_text_field");
  textField.setText("Sample response");
  textField.addToPage(formPage, { x: 30, y: 160, width: 180, height: 22, font: await formDocument.embedFont(StandardFonts.Helvetica) });
  const multilineField = form.createTextField("test_multiline_field");
  multilineField.enableMultiline();
  multilineField.setText("First line\nSecond line");
  multilineField.addToPage(formPage, { x: 30, y: 130, width: 180, height: 26, font: await formDocument.embedFont(StandardFonts.Helvetica) });
  const checkbox = form.createCheckBox("test_checkbox");
  checkbox.check();
  checkbox.addToPage(formPage, { x: 230, y: 160, width: 16, height: 16 });
  const dropdown = form.createDropdown("test_dropdown");
  dropdown.addOptions(["Draft", "Review", "Approved"]);
  dropdown.select("Review");
  dropdown.addToPage(formPage, { x: 30, y: 90, width: 140, height: 22, font: await formDocument.embedFont(StandardFonts.Helvetica) });
  const radio = form.createRadioGroup("test_radio_group");
  radio.addOptionToPage("Yes", formPage, { x: 30, y: 130, width: 16, height: 16 });
  radio.addOptionToPage("No", formPage, { x: 30, y: 100, width: 16, height: 16 });
  radio.select("No");
  form.updateFieldAppearances();
  const savedForm = await PDFDocument.load(await formDocument.save());
  const savedFields = savedForm.getForm();
  assert.equal(savedFields.getTextField("test_text_field").getText(), "Sample response", "text field values should survive PDF serialization");
  assert.equal(savedFields.getTextField("test_multiline_field").getText(), "First line\nSecond line", "multiline text field values should survive PDF serialization");
  assert.equal(savedFields.getTextField("test_multiline_field").isMultiline(), true, "multiline field flags should survive PDF serialization");
  assert.equal(savedFields.getCheckBox("test_checkbox").isChecked(), true, "checkbox state should survive PDF serialization");
  assert.deepEqual(savedFields.getDropdown("test_dropdown").getOptions(), ["Draft", "Review", "Approved"], "dropdown choices should survive PDF serialization");
  assert.deepEqual(savedFields.getDropdown("test_dropdown").getSelected(), ["Review"], "dropdown selection should survive PDF serialization");
  const savedRadio = savedFields.getRadioGroup("test_radio_group");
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
