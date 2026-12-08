import { PDFDocument, PDFName, StandardFonts, rgb } from "pdf-lib";

export type MergeContentsEntry = {
  title: string;
  pageIndex: number;
};

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const ENTRIES_PER_PAGE = 30;

export function addMergeContentsPages(
  document: PDFDocument,
  entries: MergeContentsEntry[],
  insertAt: number,
): number {
  if (!entries.length) throw new Error("Add at least one source file before creating a contents page.");
  if (!Number.isInteger(insertAt) || insertAt < 0 || insertAt > document.getPageCount()) {
    throw new Error("The contents page insertion position is invalid.");
  }

  const originalPages = document.getPages();
  for (const entry of entries) {
    if (!entry.title.trim()) throw new Error("Every contents entry needs a title.");
    if (!Number.isSafeInteger(entry.pageIndex) || entry.pageIndex < 0 || entry.pageIndex >= originalPages.length) {
      throw new Error("A contents entry points to a page that does not exist.");
    }
  }

  const destinations = entries.map(entry => originalPages[entry.pageIndex]);
  const pageCount = Math.ceil(entries.length / ENTRIES_PER_PAGE);
  const titleFont = document.embedFont
    ? null
    : null;
  void titleFont;
  const headingFontPromise = document.embedFont(StandardFonts.HelveticaBold);
  const bodyFontPromise = document.embedFont(StandardFonts.Helvetica);
  return Promise.all([headingFontPromise, bodyFontPromise]).then(([headingFont, bodyFont]) => {
    const contentsPages = Array.from({ length: pageCount }, (_, index) =>
      document.insertPage(insertAt + index, [PAGE_WIDTH, PAGE_HEIGHT]),
    );

    contentsPages.forEach((page, pageOffset) => {
      page.drawText(pageCount > 1 ? `Contents (${pageOffset + 1}/${pageCount})` : "Contents", {
        x: 44, y: PAGE_HEIGHT - 58, size: 22, font: headingFont, color: rgb(0.12, 0.16, 0.23),
      });
      page.drawText("Source document", {
        x: 44, y: PAGE_HEIGHT - 88, size: 9, font: bodyFont, color: rgb(0.42, 0.45, 0.5),
      });
      page.drawText("Page", {
        x: PAGE_WIDTH - 76, y: PAGE_HEIGHT - 88, size: 9, font: bodyFont, color: rgb(0.42, 0.45, 0.5),
      });

      const firstEntry = pageOffset * ENTRIES_PER_PAGE;
      const pageEntries = entries.slice(firstEntry, firstEntry + ENTRIES_PER_PAGE);
      pageEntries.forEach((entry, localIndex) => {
        const entryIndex = firstEntry + localIndex;
        const y = PAGE_HEIGHT - 116 - localIndex * 22;
        const label = entry.title.trim().replace(/\\s+/g, " ").slice(0, 100);
        const pageNumber = entry.pageIndex + pageCount + 1;
        page.drawText(label, {
          x: 44, y, size: 10, font: bodyFont, color: rgb(0.12, 0.16, 0.23), maxWidth: 440,
        });
        const numberText = String(pageNumber);
        const numberWidth = bodyFont.widthOfTextAtSize(numberText, 10);
        page.drawText(numberText, {
          x: PAGE_WIDTH - 44 - numberWidth, y, size: 10, font: bodyFont, color: rgb(0.12, 0.16, 0.23),
        });

        const annotation = document.context.obj({
          Type: PDFName.of("Annot"),
          Subtype: PDFName.of("Link"),
          Rect: [40, y - 4, PAGE_WIDTH - 40, y + 14],
          Border: [0, 0, 0],
          Dest: [destinations[entryIndex].ref, PDFName.of("Fit")],
        });
        page.node.addAnnot(document.context.register(annotation));
      });
      page.drawText(`Generated locally · ${pageOffset + 1} of ${pageCount}`, {
        x: 44, y: 28, size: 8, font: bodyFont, color: rgb(0.5, 0.52, 0.56),
      });
    });

    return pageCount;
  });
}
