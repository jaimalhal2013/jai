import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-form-fields-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-form-fields.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-form-fields.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument, PDFName, PDFString } = requireFromTemp("pdf-lib");
  const { assertNoInteractiveFormFieldsForMerge, createPdfFormField, flattenPdfFormsForMerge } = requireFromTemp(modulePath);

  const document = await PDFDocument.create();
  const page = document.addPage([400, 600]);
  const textName = await createPdfFormField(document, page, {
    kind: "text", x: 20, y: 520, width: 180, height: 28,
  });
  const multilineName = await createPdfFormField(document, page, {
    kind: "multiline", x: 20, y: 450, width: 180, height: 55,
  });
  const checkboxName = await createPdfFormField(document, page, {
    kind: "checkbox", x: 220, y: 520, width: 24, height: 24,
  });
  const dropdownName = await createPdfFormField(document, page, {
    kind: "dropdown", x: 20, y: 380, width: 180, height: 28,
    options: ["Draft", "Review", "Approved"],
  });
  const radioName = await createPdfFormField(document, page, {
    kind: "radio", x: 220, y: 380, width: 150, height: 72,
    options: ["Yes", "No", "Maybe"],
  });

  assert.deepEqual(
    [textName, multilineName, checkboxName, dropdownName, radioName],
    ["jai_field_1", "jai_field_2", "jai_field_3", "jai_field_4", "jai_field_5"],
    "field names should be deterministic and unique",
  );
  // A merge-time form flatten must not remove unrelated annotations such as links.
  const addLink = (rect, uri) => {
    const annotation = document.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: rect,
      Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(uri) },
    });
    page.node.addAnnot(document.context.register(annotation));
  };
  addLink([20, 320, 140, 344], "https://example.com/");
  addLink([180, 320, 340, 344], "https://openai.com/");

  assert.equal(page.node.Annots()?.size(), 9, "radio widgets and both unrelated links should be present");

  const output = await document.save();
  const reopened = await PDFDocument.load(output);
  const form = reopened.getForm();
  assert.equal(form.getFields().length, 5, "all field types should survive serialization");
  assert.equal(form.getTextField(textName).getText() || "", "");
  assert.equal(form.getTextField(multilineName).isMultiline(), true);
  assert.equal(form.getCheckBox(checkboxName).isChecked(), false);
  assert.deepEqual(form.getDropdown(dropdownName).getOptions(), ["Draft", "Review", "Approved"]);
  assert.deepEqual(form.getRadioGroup(radioName).getOptions(), ["Yes", "No", "Maybe"]);
  form.getTextField(textName).setText("Filled name");
  form.getTextField(multilineName).setText("First line\\nSecond line");
  form.getCheckBox(checkboxName).check();
  form.getDropdown(dropdownName).select("Approved");
  form.getRadioGroup(radioName).select("Yes");

  assert.throws(
    () => assertNoInteractiveFormFieldsForMerge(reopened, "source-with-fields.pdf"),
    /source-with-fields[.]pdf contains 5 interactive form field[(]s[)].*Flatten interactive form fields before merging/s,
    "merge should refuse AcroForm inputs instead of silently dropping field trees",
  );
  assert.equal(
    flattenPdfFormsForMerge(reopened, "source-with-fields.pdf"),
    5,
    "merge should flatten every source form field and report how many were changed",
  );
  assert.equal(reopened.getForm().getFields().length, 0, "flattening should remove the interactive field tree");
  const remainingAnnotations = reopened.getPage(0).node.Annots();
  assert.equal(remainingAnnotations?.size() || 0, 2, "flattening should remove widgets but preserve both unrelated links");
  const readLinks = (targetDocument, annotations) => Array.from(
    { length: annotations?.size() || 0 },
    (_, index) => {
      const annotation = targetDocument.context.lookup(annotations.get(index));
      assert.equal(annotation.get(PDFName.of("Subtype")).toString(), "/Link", "preserved annotations should remain links");
      const action = targetDocument.context.lookup(annotation.get(PDFName.of("A")));
      return {
        uri: targetDocument.context.lookup(action.get(PDFName.of("URI"))).decodeText(),
        rect: targetDocument.context.lookup(annotation.get(PDFName.of("Rect"))).asArray().map((value) => value.asNumber()),
      };
    },
  );
  assert.deepEqual(
    readLinks(reopened, remainingAnnotations).sort((a, b) => a.uri.localeCompare(b.uri)),
    [
      { uri: "https://example.com/", rect: [20, 320, 140, 344] },
      { uri: "https://openai.com/", rect: [180, 320, 340, 344] },
    ],
    "flattening should preserve each link's exact URI destination and clickable rectangle",
  );
  const merged = await PDFDocument.create();
  const copiedPages = await merged.copyPages(reopened, [0]);
  copiedPages.forEach((copiedPage) => merged.addPage(copiedPage));
  const mergedBytes = await merged.save();
  const mergedAgain = await PDFDocument.load(mergedBytes);
  assert.equal(mergedAgain.getPageCount(), 1, "flattened source pages should copy into a merged output");
  assert.equal(mergedAgain.getForm().getFields().length, 0, "merged output should not contain broken interactive field references");
  assert.ok(mergedAgain.getPage(0).node.Contents(), "flattened field appearances should remain as page content after merge");
  const mergedAnnotations = mergedAgain.getPage(0).node.Annots();
  assert.equal(mergedAnnotations?.size(), 2, "both retained links should survive page copying");
  assert.deepEqual(
    readLinks(mergedAgain, mergedAnnotations).sort((a, b) => a.uri.localeCompare(b.uri)),
    [
      { uri: "https://example.com/", rect: [20, 320, 140, 344] },
      { uri: "https://openai.com/", rect: [180, 320, 340, 344] },
    ],
    "the merged links should retain their exact destinations and clickable rectangles",
  );
  const plainDocument = await PDFDocument.create();
  plainDocument.addPage([300, 400]);
  assert.doesNotThrow(
    () => assertNoInteractiveFormFieldsForMerge(plainDocument, "plain.pdf"),
    "ordinary PDFs should remain eligible for merge",
  );

  await assert.rejects(
    createPdfFormField(reopened, reopened.getPage(0), {
      kind: "dropdown", x: 20, y: 300, width: 100, height: 24, options: [],
    }),
    /at least one dropdown option/,
  );
  await assert.rejects(
    createPdfFormField(reopened, reopened.getPage(0), {
      kind: "radio", x: 20, y: 300, width: 100, height: 24, options: ["Only one"],
    }),
    /at least two radio choices/,
  );
  await assert.rejects(
    createPdfFormField(reopened, reopened.getPage(0), {
      kind: "text", x: 390, y: 300, width: 30, height: 24,
    }),
    /fit inside the selected PDF page/,
  );
  await assert.rejects(
    createPdfFormField(reopened, reopened.getPage(0), {
      kind: "text", x: 20, y: 300, width: Number.NaN, height: 24,
    }),
    /positive and finite/,
  );

  console.log("PDF form tests passed: field creation, serialization, validation, flattening and merge output.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
