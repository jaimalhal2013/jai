import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-flip-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-flip.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-flip.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { getPdfFlipTransform } = requireFromTemp(modulePath);

  assert.deepEqual(getPdfFlipTransform("horizontal", 600, 800), {
    translateX: 600, translateY: 0, scaleX: -1, scaleY: 1,
  });
  assert.deepEqual(getPdfFlipTransform("vertical", 600, 800), {
    translateX: 0, translateY: 800, scaleX: 1, scaleY: -1,
  });
  assert.throws(() => getPdfFlipTransform("horizontal", 0, 800), /positive finite/);
  assert.throws(() => getPdfFlipTransform("vertical", 600, Number.NaN), /positive finite/);
  assert.throws(() => getPdfFlipTransform("diagonal", 600, 800), /Choose horizontal or vertical/);

  console.log("PDF flip tests passed: horizontal/vertical transforms and invalid dimensions.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
