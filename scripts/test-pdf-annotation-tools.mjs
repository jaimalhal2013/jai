import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { PDFDocument, PDFName, PDFString } = require("pdf-lib");
const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-annotation-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-annotation-tools.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true },
  }).outputText;
  const helperPath = join(process.cwd(), "lib", ".pdf-annotation-tools-test.cjs");
  await writeFile(helperPath, compiled, "utf8");
  const { listPdfHyperlinks, updatePdfHyperlink, updatePdfHyperlinkTarget, replacePdfHyperlinkHost, removePdfHyperlinks } =
    createRequire(join(temporaryDirectory, "test.cjs"))(helperPath);

  const document = await PDFDocument.create();
  const page = document.addPage([300, 200]);
  const destinationPage = document.addPage([300, 200]);
  const link = document.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [10, 10, 100, 30], Border: [0, 0, 0],
    F: 4, A: { Type: "Action", S: "URI", URI: PDFString.of("https://old.example/path"), IsMap: true },
  });
  const secondWebLink = document.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [110, 10, 200, 30],
    A: { Type: "Action", S: "URI", URI: PDFString.of("http://old.example/another?q=1#section") },
  });
  const internalLink = document.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [110, 10, 200, 30], Dest: "chapter-one",
  });
  const emailLink = document.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [10, 40, 100, 60],
    A: { Type: "Action", S: "URI", URI: PDFString.of("mailto:help@example.com") },
  });
  const phoneLink = document.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [110, 40, 200, 60],
    A: { Type: "Action", S: "URI", URI: PDFString.of("tel:+14155550100") },
  });
  const goToActionLink = document.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [10, 70, 100, 90],
    A: { Type: "Action", S: "GoTo", D: [destinationPage.ref, PDFName.of("Fit")] },
  });
  const note = document.context.obj({
    Type: "Annot", Subtype: "Text", Rect: [20, 100, 40, 120], Contents: PDFString.of("Keep this note"),
  });
  const widget = document.context.obj({
    Type: "Annot", Subtype: "Widget", Rect: [50, 70, 150, 90], FT: "Tx", T: PDFString.of("keepField"),
  });
  page.node.set(PDFName.of("Annots"), document.context.obj([link, secondWebLink, internalLink, emailLink, phoneLink, goToActionLink, note, widget]));

  const listed = listPdfHyperlinks(document);
  assert.equal(listed.length, 6, "web, email, phone and both internal-link forms should be discoverable");
  assert.equal(listed[0].url, "https://old.example/path");
  assert.equal(listed[0].kind, "web");
  assert.equal(listed[1].url, "http://old.example/another?q=1#section");
  assert.equal(listed[1].kind, "web");
  assert.equal(listed[2].url, null);
  assert.equal(listed[2].kind, "internal");
  assert.equal(listed[2].destinationPageNumber, null, "named destinations remain discoverable even if not resolved to page numbers");
  assert.equal(listed[3].kind, "email");
  assert.equal(listed[3].url, "mailto:help@example.com");
  assert.equal(listed[4].kind, "phone");
  assert.equal(listed[4].url, "tel:+14155550100");
  assert.equal(listed[5].kind, "internal");
  assert.equal(listed[5].destinationPageNumber, 2, "GoTo action destinations should resolve to their page number");

  updatePdfHyperlink(document, 0, listed[0].annotationIndex, "https://new.example/document");
  updatePdfHyperlinkTarget(document, 0, listed[2].annotationIndex, { kind: "page", pageNumber: 2 });
  updatePdfHyperlinkTarget(document, 0, listed[3].annotationIndex, { kind: "email", value: "contact@example.org" });
  updatePdfHyperlinkTarget(document, 0, listed[4].annotationIndex, { kind: "phone", value: "+44 20 7946 0958" });
  updatePdfHyperlinkTarget(document, 0, listed[5].annotationIndex, { kind: "web", value: "https://docs.example.com/start" });
  assert.equal(replacePdfHyperlinkHost(document, "old.example", "https://migrated.example"), 1, "only matching web hosts should be migrated");
  assert.throws(() => replacePdfHyperlinkHost(document, "old.example/path", "new.example"), /only a domain name/i);
  assert.throws(() => replacePdfHyperlinkHost(document, "same.example", "https://same.example"), /must be different/);
  assert.throws(
    () => updatePdfHyperlink(document, 0, listed[0].annotationIndex, "javascript:alert(1)"),
    /Only HTTP and HTTPS/,
    "unsafe schemes must be rejected",
  );
  assert.throws(
    () => updatePdfHyperlink(document, 0, listed[2].annotationIndex, "https://new.example"),
    /Only existing web hyperlinks/,
    "internal destinations must not be silently converted",
  );

  const saved = await PDFDocument.load(await document.save());
  const savedAnnotations = saved.getPage(0).node.Annots();
  const savedLink = saved.context.lookup(savedAnnotations.get(0));
  const savedAction = saved.context.lookup(savedLink.get(PDFName.of("A")));
  assert.equal(savedAction.get(PDFName.of("URI")).decodeText(), "https://new.example/document");
  assert.equal(savedLink.get(PDFName.of("Rect")).size(), 4, "link rectangle must be preserved");
  assert.equal(savedLink.get(PDFName.of("Border")).size(), 3, "link border must be preserved");
  assert.equal(savedLink.get(PDFName.of("F")).asNumber(), 4, "annotation flags must be preserved");
  assert.equal(savedAction.get(PDFName.of("IsMap")).toString(), "true", "other action entries must be preserved");
  assert.equal(listPdfHyperlinks(saved)[0].url, "https://new.example/document");
  const savedLinks = listPdfHyperlinks(saved);
  assert.equal(savedLinks[1].url, "http://migrated.example/another?q=1#section", "bulk migration should preserve scheme, path, query and fragment");
  assert.equal(savedLinks[2].kind, "internal");
  assert.equal(savedLinks[2].destinationPageNumber, 2, "named destination update should persist as an internal page destination");
  assert.equal(savedLinks[3].kind, "email");
  assert.equal(savedLinks[3].url, "mailto:contact@example.org");
  assert.equal(savedLinks[4].kind, "phone");
  assert.equal(savedLinks[4].url, "tel:+442079460958");
  assert.equal(savedLinks[5].kind, "web");
  assert.equal(savedLinks[5].url, "https://docs.example.com/start", "GoTo action should be replaceable by a web link");

  const portDocument = await PDFDocument.create();
  const portPage = portDocument.addPage([300, 200]);
  const port8080 = portDocument.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [10, 10, 100, 30],
    A: { Type: "Action", S: "URI", URI: PDFString.of("https://old.example:8080/selected") },
  });
  const port9090 = portDocument.context.obj({
    Type: "Annot", Subtype: "Link", Rect: [110, 10, 200, 30],
    A: { Type: "Action", S: "URI", URI: PDFString.of("https://old.example:9090/untouched") },
  });
  portPage.node.set(PDFName.of("Annots"), portDocument.context.obj([port8080, port9090]));
  assert.equal(
    replacePdfHyperlinkHost(portDocument, "old.example:8080", "new.example:8443"),
    1,
    "an explicitly supplied source port should restrict migration to that port",
  );
  const portLinks = listPdfHyperlinks(portDocument);
  assert.equal(portLinks[0].url, "https://new.example:8443/selected");
  assert.equal(portLinks[1].url, "https://old.example:9090/untouched", "links on other ports should remain unchanged");

  assert.equal(removePdfHyperlinks(saved), 6, "all web, email, phone and internal link annotations should be removable");
  const remaining = saved.getPage(0).node.Annots();
  assert.ok(remaining, "non-link annotations should remain on the page");
  const subtypes = [];
  for (let index = 0; index < remaining.size(); index += 1) {
    const annotation = saved.context.lookup(remaining.get(index));
    subtypes.push(annotation.get(PDFName.of("Subtype")).toString());
  }
  assert.deepEqual(subtypes.sort(), ["/Text", "/Widget"], "notes and form widgets must be preserved");
  assert.equal(removePdfHyperlinks(saved), 0, "running removal again should be harmless");
  console.log("PDF annotation tests passed: links listed, edited and domain-migrated safely; internal links, notes and widgets preserved.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
  await rm(join(process.cwd(), "lib", ".pdf-annotation-tools-test.cjs"), { force: true });
}
