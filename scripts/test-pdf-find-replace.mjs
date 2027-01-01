import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const temporaryDirectory = await mkdtemp(join(process.cwd(), ".pdf-find-replace-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-find-replace.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
  }).outputText;
  const modulePath = join(temporaryDirectory, "pdf-find-replace.cjs");
  await writeFile(modulePath, compiled, "utf8");
  const requireFromTemp = createRequire(join(temporaryDirectory, "test.cjs"));
  const { replaceTextOccurrences } = requireFromTemp(modulePath);

  assert.deepEqual(replaceTextOccurrences("One one ONE", "one", "two"), {
    text: "two two two", matches: 3,
  });
  assert.deepEqual(replaceTextOccurrences("a+b a+b", "a+b", "x", true), {
    text: "x x", matches: 2,
  });
  assert.deepEqual(replaceTextOccurrences("No match", "missing", "value"), {
    text: "No match", matches: 0,
  });
  assert.throws(() => replaceTextOccurrences("text", "", "value"), /Enter text to find/);

  console.log("PDF find/replace tests passed: case-insensitive matches, literal metacharacters, no-match and validation.");
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}
