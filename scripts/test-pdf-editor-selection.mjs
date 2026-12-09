import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const directory = await mkdtemp(join(process.cwd(), ".pdf-editor-selection-test-"));
try {
  const source = await readFile(join(process.cwd(), "lib/pdf-editor-selection.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, esModuleInterop: true },
  }).outputText;
  const helperPath = join(directory, "pdf-editor-selection.cjs");
  await writeFile(helperPath, compiled, "utf8");
  const { togglePageScopedEditorSelection, translateSelectedEditorObjects, translateSelectedEditorGroups, collectEditorTextObjects, getEditorViewportPdfBounds, getAlignedEditorObjectPosition } = createRequire(import.meta.url)(helperPath);

  const texts = [{ id: "t1", page: 1, x: 10, y: 20, text: "First" }, { id: "t2", page: 1, x: 30, y: 40, text: "Second" }, { id: "t3", page: 2, x: 50, y: 60, text: "Third" }];
  const graphics = [{ id: "g1", page: 1, x: 70, y: 80 }, { id: "g2", page: 2, x: 90, y: 100 }];
  const mixed = togglePageScopedEditorSelection(texts[1], ["t1"], ["g1"], texts, graphics);
  assert.deepEqual(mixed, { selectedIds: ["t1", "t2"], otherSelectedIds: ["g1"], reset: false });

  const deselected = togglePageScopedEditorSelection(texts[0], ["t1"], ["g1"], texts, graphics);
  assert.deepEqual(deselected, { selectedIds: [], otherSelectedIds: ["g1"], reset: false });

  const changedPage = togglePageScopedEditorSelection(texts[2], ["t1"], ["g1"], texts, graphics);
  assert.deepEqual(changedPage, { selectedIds: ["t3"], otherSelectedIds: [], reset: true });

  const moved = translateSelectedEditorObjects(texts, ["t1", "t3"], -15, 5);
  assert.deepEqual(moved.map(({ x, y }) => [x, y]), [[0, 25], [30, 40], [40, 65]]);
  assert.deepEqual(translateSelectedEditorObjects(texts, [], 10, 10), texts);
  const mixedMove = translateSelectedEditorGroups(texts, graphics, ["t1"], ["g1"], -15, -6);
  assert.deepEqual(mixedMove.textItems.map(({ x, y }) => [x, y]), [[0, 14], [30, 40], [50, 60]]);
  assert.deepEqual(mixedMove.graphicItems.map(({ x, y }) => [x, y]), [[60, 74], [90, 100]]);
  assert.equal(mixedMove.graphicItems[0].x - mixedMove.textItems[0].x, 60);
  const rotatedCropBounds = getEditorViewportPdfBounds({
    width: 600,
    height: 800,
    convertToPdfPoint: (x, y) => [100 + y, 800 - x],
  });
  assert.deepEqual(rotatedCropBounds, { left: 100, right: 900, bottom: 200, top: 800 });
  const alignmentTarget = { x: 350, y: 450, width: "100", height: "50" };
  assert.deepEqual(getAlignedEditorObjectPosition(alignmentTarget, rotatedCropBounds, "left"), { x: 100, y: 450 });
  assert.deepEqual(getAlignedEditorObjectPosition(alignmentTarget, rotatedCropBounds, "center"), { x: 450, y: 450 });
  assert.deepEqual(getAlignedEditorObjectPosition(alignmentTarget, rotatedCropBounds, "right"), { x: 800, y: 450 });
  assert.deepEqual(getAlignedEditorObjectPosition(alignmentTarget, rotatedCropBounds, "top"), { x: 350, y: 750 });
  assert.deepEqual(getAlignedEditorObjectPosition(alignmentTarget, rotatedCropBounds, "middle"), { x: 350, y: 475 });
  assert.deepEqual(getAlignedEditorObjectPosition(alignmentTarget, rotatedCropBounds, "bottom"), { x: 350, y: 200 });

  const graphicsPageReset = togglePageScopedEditorSelection(graphics[1], ["t1"], ["g1"], texts, graphics);
  assert.deepEqual(graphicsPageReset, { selectedIds: ["g2"], otherSelectedIds: [], reset: true });
  const graphicsOnlyMove = translateSelectedEditorGroups(texts, graphics, [], ["g1"], 12, 8);
  assert.deepEqual(graphicsOnlyMove.graphicItems.map(({ x, y }) => [x, y]), [[82, 88], [90, 100]]);
  assert.deepEqual(graphicsOnlyMove.textItems, texts);
  const noOpMixedMove = translateSelectedEditorGroups(texts, graphics, ["missing-text"], ["missing-graphic"], 12, 8);
  assert.deepEqual(noOpMixedMove.textItems, texts);
  assert.deepEqual(noOpMixedMove.graphicItems, graphics);
  assert.throws(() => getEditorViewportPdfBounds({
    width: 100,
    height: 100,
    convertToPdfPoint: (x, y) => [x === 0 && y === 0 ? Number.NaN : x, y],
  }), /invalid coordinates/i);
  const collected = collectEditorTextObjects(texts.slice(0, 2), "t1", { ...texts[0], text: "Updated" });
  assert.deepEqual(collected.map((item) => item.id), ["t2", "t1"]);
  assert.equal(collected[1].text, "Updated");
  assert.deepEqual(collectEditorTextObjects(texts.slice(0, 2), "t1", null), texts.slice(0, 2));
  console.log("PDF editor selection tests passed.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
