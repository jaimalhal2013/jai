export type PdfBookmarkStart = { page: number; title: string };
export type PdfBookmarkSection = { title: string; pageIndices: number[] };

export function buildPdfBookmarkSections(
  pageCount: number,
  bookmarkStarts: PdfBookmarkStart[],
): PdfBookmarkSection[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new Error("PDF page count must be a positive integer.");
  }
  if (!Array.isArray(bookmarkStarts)) {
    throw new Error("Bookmark starts must be an array.");
  }

  const ordered = bookmarkStarts
    .map((item, index) => {
      if (!item || !Number.isInteger(item.page) || item.page < 0 || item.page >= pageCount) {
        throw new Error("Bookmark page indices must be within the PDF page range.");
      }
      return { page: item.page, title: String(item.title || "").trim() || "Bookmark", index };
    })
    .sort((a, b) => a.page - b.page || a.index - b.index);

  const unique = ordered.filter((item, index) => index === 0 || item.page !== ordered[index - 1].page);
  if (!unique.length) {
    throw new Error("No usable PDF bookmarks were found. Create bookmarks first, then try again.");
  }

  const boundaries = unique[0].page > 0
    ? [{ page: 0, title: "Introduction" }, ...unique]
    : unique;

  return boundaries.map((item, index) => {
    const end = index + 1 < boundaries.length ? boundaries[index + 1].page : pageCount;
    return {
      title: item.title,
      pageIndices: Array.from({ length: end - item.page }, (_, offset) => item.page + offset),
    };
  });
}
