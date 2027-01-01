import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile("lib/pdf-redaction.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 },
}).outputText;
const module = { exports: {} };
new Function("module", "exports", compiled)(module, module.exports);
const { validatePdfRedactionRectangle } = module.exports;

assert.deepEqual(
  validatePdfRedactionRectangle({ x: 20, y: 30, width: 70, height: 40 }, [0, 0, 300, 400]),
  { x: 20, y: 30, width: 70, height: 40 },
);
assert.deepEqual(
  validatePdfRedactionRectangle({ x: -30, y: -20, width: 70, height: 40 }, [-50, -40, 250, 360]),
  { x: -30, y: -20, width: 70, height: 40 },
  "redaction should support pages with non-zero and negative visible origins",
);
assert.deepEqual(
  validatePdfRedactionRectangle({ x: 200, y: 300, width: 50, height: 60 }, [0, 0, 250, 360]),
  { x: 200, y: 300, width: 50, height: 60 },
  "a redaction area may end exactly at the visible page edge",
);

assert.throws(
  () => validatePdfRedactionRectangle({ x: 20, y: 30, width: 0, height: 40 }, [0, 0, 300, 400]),
  /width and height must be greater than zero/,
);
assert.throws(
  () => validatePdfRedactionRectangle({ x: 20, y: 30, width: -1, height: 40 }, [0, 0, 300, 400]),
  /width and height must be greater than zero/,
);
assert.throws(
  () => validatePdfRedactionRectangle({ x: 20, y: 30, width: 70, height: Number.NaN }, [0, 0, 300, 400]),
  /finite numbers/,
);
assert.throws(
  () => validatePdfRedactionRectangle({ x: -1, y: 30, width: 70, height: 40 }, [0, 0, 300, 400]),
  /fit completely inside/,
);
assert.throws(
  () => validatePdfRedactionRectangle({ x: 20, y: 30, width: 70, height: 40 }, [0, 0, 80, 400]),
  /fit completely inside/,
);
assert.throws(
  () => validatePdfRedactionRectangle({ x: 20, y: 390, width: 70, height: 20 }, [0, 0, 300, 400]),
  /fit completely inside/,
);
assert.throws(
  () => validatePdfRedactionRectangle({ x: 20, y: 30, width: 70, height: 40 }, [0, 0, 0, 400]),
  /invalid visible bounds/,
);
assert.throws(
  () => validatePdfRedactionRectangle({ x: 20, y: 30, width: 70, height: 40 }, [0, 0, Number.NaN, 400]),
  /invalid visible bounds/,
);

console.log("PDF redaction validation tests passed: visible-page bounds, positive geometry and offset origins.");
