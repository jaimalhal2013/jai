export type EditorSelectionItem = { id: string; page: number };
export type EditorPositionedItem = { id: string; x: number; y: number };

export function togglePageScopedEditorSelection<T extends EditorSelectionItem, U extends EditorSelectionItem>(
  item: EditorSelectionItem,
  selectedIds: readonly string[],
  otherSelectedIds: readonly string[],
  items: readonly T[],
  otherItems: readonly U[],
): { selectedIds: string[]; otherSelectedIds: string[]; reset: boolean } {
  const selectedPages = [
    ...selectedIds.map((id) => items.find((existing) => existing.id === id)?.page),
    ...otherSelectedIds.map((id) => otherItems.find((existing) => existing.id === id)?.page),
  ].filter((page): page is number => page !== undefined);
  const reset = selectedPages.some((page) => page !== item.page);
  const currentIds = reset ? [] : [...selectedIds];
  const otherIds = reset ? [] : [...otherSelectedIds];
  const nextIds = currentIds.includes(item.id)
    ? currentIds.filter((id) => id !== item.id)
    : [...currentIds, item.id];
  return { selectedIds: nextIds, otherSelectedIds: otherIds, reset };
}

export function translateSelectedEditorObjects<T extends EditorPositionedItem>(
  items: readonly T[],
  selectedIds: readonly string[],
  deltaX: number,
  deltaY: number,
): T[] {
  if (!selectedIds.length || (!deltaX && !deltaY)) return [...items];
  const selected = new Set(selectedIds);
  return items.map((item) => selected.has(item.id)
    ? { ...item, x: Math.max(0, item.x + deltaX), y: Math.max(0, item.y + deltaY) }
    : item);
}

export function collectEditorTextObjects<T extends { id: string }>(
  savedObjects: readonly T[],
  activeObjectId: string | null,
  currentObject: T | null,
): T[] {
  const saved = currentObject
    ? savedObjects.filter((item) => item.id !== activeObjectId)
    : [...savedObjects];
  return currentObject ? [...saved, currentObject] : saved;
}

export function translateSelectedEditorGroups<T extends EditorPositionedItem, U extends EditorPositionedItem>(
  textItems: readonly T[],
  graphicItems: readonly U[],
  selectedTextIds: readonly string[],
  selectedGraphicIds: readonly string[],
  deltaX: number,
  deltaY: number,
): { textItems: T[]; graphicItems: U[] } {
  return {
    textItems: translateSelectedEditorObjects(textItems, selectedTextIds, deltaX, deltaY),
    graphicItems: translateSelectedEditorObjects(graphicItems, selectedGraphicIds, deltaX, deltaY),
  };
}
