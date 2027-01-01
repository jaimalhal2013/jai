import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-link-annotation-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-link-annotation.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-link-annotation.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { PDFDocument, PDFName, PDFString, PDFArray, PDFDict } = requireFromTemp("pdf-lib");
  const { addPdfLinkAnnotation } = requireFromTemp(modulePath);

  const document = await PDFDocument.create();
  document.addPage([300, 400]);
  document.addPage([300, 400]);
  const rects = [
    [10, 10, 100, 30],
    [10, 50, 100, 70],
    [10, 90, 100, 110],
    [10, 130, 100, 150],
  ];
  addPdfLinkAnnotation(document, 0, rects[0], { kind: "web", value: "https://example.com/path?q=1#section" });
  addPdfLinkAnnotation(document, 0, rects[1], { kind: "email", value: "help@example.com" });
  addPdfLinkAnnotation(document, 0, rects[2], { kind: "phone", value: "+1 (415) 555-0100" });
  addPdfLinkAnnotation(document, 0, rects[3], { kind: "page", pageNumber: 2 });
  assert.equal(document.getPage(0).node.Annots()?.size(), 4);

  const reopened = await PDFDocument.load(await document.save());
  const annotations = reopened.getPage(0).node.Annots();
  assert.equal(annotations?.size(), 4);
  const links = [];
  for (let index = 0; index < (annotations?.size() || 0); index += 1) {
    const annotation = reopened.context.lookup(annotations.get(index), PDFDict);
    assert.equal(annotation.lookup(PDFName.of("Subtype"), PDFName).toString(), "/Link");
    const actualRect = annotation.lookup(PDFName.of("Rect"), PDFArray).asArray().map(value => value.asNumber());
    const actionRef = annotation.get(PDFName.of("A"));
    if (actionRef) {
      const action = reopened.context.lookup(actionRef, PDFDict);
      links.push({
        rect: actualRect,
        action: action.lookup(PDFName.of("S"), PDFName).toString(),
        uri: action.lookup(PDFName.of("URI"), PDFString).decodeText(),
      });
    } else {
      const destination = annotation.lookup(PDFName.of("Dest"), PDFArray);
      links.push({
        rect: actualRect,
        destinationPage: destination.get(0).toString(),
      });
    }
  }

  assert.deepEqual(links, [
    { rect: rects[0], action: "/URI", uri: "https://example.com/path?q=1#section" },
    { rect: rects[1], action: "/URI", uri: "mailto:help@example.com" },
    { rect: rects[2], action: "/URI", uri: "tel:+14155550100" },
    { rect: rects[3], destinationPage: reopened.getPage(1).ref.toString() },
  ]);

  assert.throws(() => addPdfLinkAnnotation(document, 0, rects[0], { kind: "web", value: "javascript:alert(1)" }), /http:\/\/ or https:\/\//);
  assert.throws(() => addPdfLinkAnnotation(document, 0, rects[0], { kind: "email", value: "not-an-email" }), /valid email address/);
  assert.throws(() => addPdfLinkAnnotation(document, 0, rects[0], { kind: "phone", value: "123" }), /5 to 15 digits/);
  assert.throws(() => addPdfLinkAnnotation(document, 0, rects[0], { kind: "page", pageNumber: 3 }), /existing destination page/);
  assert.throws(() => addPdfLinkAnnotation(document, 4, rects[0], { kind: "page", pageNumber: 1 }), /selected page does not exist/);
  assert.throws(() => addPdfLinkAnnotation(document, 0, [-1, 10, 100, 30], { kind: "web", value: "https://example.com" }), /fit inside/);
  assert.throws(() => addPdfLinkAnnotation(document, 0, [10, 10, 10, 30], { kind: "web", value: "https://example.com" }), /positive size/);

  console.log("PDF link annotation tests passed: website, email, phone and internal-page link destinations.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
