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
  const moving = items.filter((item) => selected.has(item.id));
  const boundedDeltaX = moving.length ? Math.max(deltaX, -Math.min(...moving.map((item) => item.x))) : deltaX;
  const boundedDeltaY = moving.length ? Math.max(deltaY, -Math.min(...moving.map((item) => item.y))) : deltaY;
  return items.map((item) => selected.has(item.id)
    ? { ...item, x: item.x + boundedDeltaX, y: item.y + boundedDeltaY }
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
  const selectedText = textItems.filter((item) => selectedTextIds.includes(item.id));
  const selectedGraphics = graphicItems.filter((item) => selectedGraphicIds.includes(item.id));
  const moving = [...selectedText, ...selectedGraphics];
  if (!moving.length || (!deltaX && !deltaY)) {
    return { textItems: [...textItems], graphicItems: [...graphicItems] };
  }
  const boundedDeltaX = Math.max(deltaX, -Math.min(...moving.map((item) => item.x)));
  const boundedDeltaY = Math.max(deltaY, -Math.min(...moving.map((item) => item.y)));
  const move = <T extends EditorPositionedItem>(items: readonly T[], ids: readonly string[]): T[] => {
    const selected = new Set(ids);
    return items.map((item) => selected.has(item.id)
      ? { ...item, x: item.x + boundedDeltaX, y: item.y + boundedDeltaY }
      : item);
  };
  return {
    textItems: move(textItems, selectedTextIds),
    graphicItems: move(graphicItems, selectedGraphicIds),
  };
}
