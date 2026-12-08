import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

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

  console.log("QPDF linearization tests passed: header marker detection.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
