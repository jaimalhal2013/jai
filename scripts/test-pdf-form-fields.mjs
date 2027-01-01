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
  const linkSource = await readFile(join(process.cwd(), "lib/pdf-link-destinations.ts"), "utf8");
  const linkCompiled = ts.transpileModule(linkSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const linkModulePath = join(temporaryDirectory, "pdf-link-destinations.cjs");
  await writeFile(linkModulePath, linkCompiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument, PDFName, PDFString } = requireFromTemp("pdf-lib");
  const { assertNoInteractiveFormFieldsForMerge, createPdfFormField, flattenPdfFormsForMerge } = requireFromTemp(modulePath);
  const { remapCopiedPageInternalLinks } = requireFromTemp(linkModulePath);

  const document = await PDFDocument.create();
  const page = document.addPage([400, 600]);
  const destinationPage = document.addPage([400, 600]);
  destinationPage.drawText("INTERNAL LINK TARGET");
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
  const internalLink = document.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [20, 280, 180, 304],
    Border: [0, 0, 0],
    Dest: [destinationPage.ref, PDFName.of("Fit")],
  });
  page.node.addAnnot(document.context.register(internalLink));
  const goToActionLink = document.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [200, 280, 360, 304],
    Border: [0, 0, 0],
    A: {
      Type: "Action",
      S: "GoTo",
      D: [page.ref, PDFName.of("Fit")],
    },
  });
  page.node.addAnnot(document.context.register(goToActionLink));

  assert.equal(page.node.Annots()?.size(), 11, "radio widgets and all four unrelated links should be present");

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
  assert.equal(remainingAnnotations?.size() || 0, 4, "flattening should remove widgets but preserve all unrelated links");
  const readLinks = (targetDocument, annotations) => Array.from(
    { length: annotations?.size() || 0 },
    (_, index) => {
      const annotation = targetDocument.context.lookup(annotations.get(index));
      assert.equal(annotation.get(PDFName.of("Subtype")).toString(), "/Link", "preserved annotations should remain links");
      const rect = targetDocument.context.lookup(annotation.get(PDFName.of("Rect"))).asArray().map((value) => value.asNumber());
      const actionRef = annotation.get(PDFName.of("A"));
      if (actionRef) {
        const action = targetDocument.context.lookup(actionRef);
        if (action.get(PDFName.of("S"))?.toString() === "/URI") {
          return {
            uri: targetDocument.context.lookup(action.get(PDFName.of("URI"))).decodeText(),
            rect,
          };
        }
        const destination = targetDocument.context.lookup(action.get(PDFName.of("D")));
        return {
          destinationPage: destination.get(0).toString(),
          rect,
        };
      }
      const directDestination = annotation.get(PDFName.of("Dest"));
      if (directDestination) {
        const destination = targetDocument.context.lookup(directDestination);
        return {
          destinationPage: destination.get(0).toString(),
          rect,
        };
      }
      const action = targetDocument.context.lookup(annotation.get(PDFName.of("A")));
      const destination = targetDocument.context.lookup(action.get(PDFName.of("D")));
      return {
        destinationPage: destination.get(0).toString(),
        rect,
      };
    },
  );
  assert.deepEqual(
    readLinks(reopened, remainingAnnotations).sort((a, b) => (a.uri || a.destinationPage).localeCompare(b.uri || b.destinationPage)),
    [
      { uri: "https://example.com/", rect: [20, 320, 140, 344] },
      { uri: "https://openai.com/", rect: [180, 320, 340, 344] },
      { destinationPage: reopened.getPage(1).ref.toString(), rect: [20, 280, 180, 304] },
      { destinationPage: reopened.getPage(0).ref.toString(), rect: [200, 280, 360, 304] },
    ].sort((a, b) => (a.uri || a.destinationPage).localeCompare(b.uri || b.destinationPage)),
    "flattening should preserve URI links and the internal destination page",
  );
  const merged = await PDFDocument.create();
  const copiedPages = await merged.copyPages(reopened, [0, 1]);
  assert.equal(
    remapCopiedPageInternalLinks(reopened, merged, [0, 1], copiedPages),
    2,
    "both direct destinations and GoTo action destinations should be remapped to copied pages",
  );
  copiedPages.forEach((copiedPage) => merged.addPage(copiedPage));
  const mergedBytes = await merged.save();
  const mergedAgain = await PDFDocument.load(mergedBytes);
  assert.equal(mergedAgain.getPageCount(), 2, "all flattened source pages should copy into the merged output");
  assert.equal(mergedAgain.getForm().getFields().length, 0, "merged output should not contain broken interactive field references");
  assert.ok(mergedAgain.getPage(0).node.Contents(), "flattened field appearances should remain as page content after merge");
  const mergedAnnotations = mergedAgain.getPage(0).node.Annots();
  assert.equal(mergedAnnotations?.size(), 4, "all four retained links should survive page copying");
  const mergedLinks = readLinks(mergedAgain, mergedAnnotations);
  assert.deepEqual(
    mergedLinks.filter((link) => link.uri).sort((a, b) => a.uri.localeCompare(b.uri)),
    [
      { uri: "https://example.com/", rect: [20, 320, 140, 344] },
      { uri: "https://openai.com/", rect: [180, 320, 340, 344] },
    ],
    "the merged URI links should retain their exact destinations and clickable rectangles",
  );
  assert.deepEqual(
    mergedLinks.filter((link) => link.destinationPage).sort((a, b) => a.rect[0] - b.rect[0]),
    [
      { destinationPage: mergedAgain.getPage(1).ref.toString(), rect: [20, 280, 180, 304] },
      { destinationPage: mergedAgain.getPage(0).ref.toString(), rect: [200, 280, 360, 304] },
    ],
    "both merged internal-link forms should target copied output pages, not detached source references",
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
