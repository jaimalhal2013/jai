import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const directory = await mkdtemp(join(process.cwd(), ".pdf-annotation-cleanup-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-annotation-cleanup.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(directory, "pdf-annotation-cleanup.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(directory, "test.cjs"));
  const { PDFDocument, PDFName, PDFDict } = requireFromTemp("pdf-lib");
  const { removePdfAnnotationsByCategory } = requireFromTemp(modulePath);

  const createFixture = async () => {
    const document = await PDFDocument.create();
    const first = document.addPage([300, 400]);
    const second = document.addPage([300, 400]);
    const add = (page, subtype, y) => {
      const annotation = document.context.obj({
        Type: "Annot",
        Subtype: subtype,
        Rect: [10, y, 40, y + 20],
      });
      page.node.addAnnot(document.context.register(annotation));
    };
    const subtypes = [
      "Highlight", "Underline", "StrikeOut", "Squiggly",
      "Text", "FreeText", "Link", "Widget",
      "Ink", "Square", "Stamp", "CustomSubtype",
    ];
    subtypes.forEach((subtype, index) => add(index === 11 ? second : first, subtype, 10 + index * 24));
    return { document, subtypes };
  };

  const { document, subtypes } = await createFixture();
  assert.equal(removePdfAnnotationsByCategory(document, ["markup"]), 4);
  assert.equal(removePdfAnnotationsByCategory(document, ["comments"]), 2);
  assert.equal(removePdfAnnotationsByCategory(document, ["links"]), 1);
  assert.equal(removePdfAnnotationsByCategory(document, ["forms"]), 1);
  assert.equal(removePdfAnnotationsByCategory(document, ["drawings"]), 2);
  assert.equal(removePdfAnnotationsByCategory(document, ["stamps"]), 1);
  assert.equal(removePdfAnnotationsByCategory(document, ["other"]), 1);
  assert.equal(
    document.getPages().reduce((total, page) => total + (page.node.Annots()?.size() || 0), 0),
    0,
    "all categories should be independently removable",
  );

  const mixed = await createFixture();
  const removed = removePdfAnnotationsByCategory(mixed.document, ["markup", "drawings"]);
  assert.equal(removed, 6);
  const remaining = mixed.document.getPages().flatMap(page => {
    const annotations = page.node.Annots();
    return Array.from({ length: annotations?.size() || 0 }, (_, index) => {
      const annotation = mixed.document.context.lookup(annotations.get(index), PDFDict);
      return annotation.get(PDFName.of("Subtype")).toString();
    });
  });
  assert.deepEqual(
    remaining.sort(),
    ["/Text", "/FreeText", "/Link", "/Widget", "/Stamp", "/CustomSubtype"].sort(),
    "selective removal should preserve unrelated annotations",
  );

  const all = await createFixture();
  assert.equal(removePdfAnnotationsByCategory(all.document, "all"), subtypes.length);
  assert.equal(all.document.getPages().every(page => !page.node.Annots()), true);
  assert.throws(() => removePdfAnnotationsByCategory(all.document, []), /at least one valid annotation category/);
  assert.throws(() => removePdfAnnotationsByCategory(all.document, ["unknown"]), /at least one valid annotation category/);

  console.log("PDF annotation cleanup tests passed: selective markup, comments, links, forms, drawings, stamps, other and all-category removal.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
