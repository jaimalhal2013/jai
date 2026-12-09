export type AlternateStart = "first" | "second";

export interface AlternatePage {
  sourceIndex: 0 | 1;
  pageIndex: number;
}

/**
 * Interleave zero-based page indices from two documents. The selected source
 * gets the first turn; when it runs out, all remaining pages from the other
 * source are appended in their original order.
 */
export function buildAlternatePageOrder(
  firstPageCount: number,
  secondPageCount: number,
  start: AlternateStart = "first",
): AlternatePage[] {
  if (!Number.isInteger(firstPageCount) || firstPageCount < 0 ||
      !Number.isInteger(secondPageCount) || secondPageCount < 0) {
    throw new Error("PDF page counts must be non-negative integers.");
  }
  if (firstPageCount + secondPageCount === 0) {
    throw new Error("At least one source PDF must contain a page.");
  }

  const counts = [firstPageCount, secondPageCount] as const;
  const order: AlternatePage[] = [];
  const next = [0, 0];
  let turn: 0 | 1 = start === "first" ? 0 : 1;

  while (next[0] < counts[0] || next[1] < counts[1]) {
    if (next[turn] >= counts[turn]) turn = turn === 0 ? 1 : 0;
    if (next[turn] < counts[turn]) {
      order.push({ sourceIndex: turn, pageIndex: next[turn] });
      next[turn]++;
    }
    turn = turn === 0 ? 1 : 0;
  }
  return order;
}
