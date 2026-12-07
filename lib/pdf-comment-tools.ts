import { PDFDocument, PDFDict, PDFHexString, PDFName, PDFString } from "pdf-lib";

/** Add a standard PDF sticky-note text annotation at a page coordinate. */
export function addPdfComment(
  document: PDFDocument,
  options: { pageIndex: number; x: number; y: number; text: string; author?: string },
): void {
  const { pageIndex, x, y } = options;
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= document.getPageCount()) {
    throw new Error("Choose a page that exists in this PDF.");
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error("Comment coordinates must be valid numbers.");
  }
  const page = document.getPage(pageIndex);
  const { width, height } = page.getSize();
  const iconSize = 24;
  if (x < 0 || y < 0 || x + iconSize > width || y + iconSize > height) {
    throw new Error("Place the comment icon fully inside the selected page.");
  }
  const text = options.text.trim();
  if (!text) throw new Error("Enter a comment before adding it.");
  if (text.length > 4000) throw new Error("Comments must be 4000 characters or fewer.");
  const author = (options.author || "Jai PDF Tools").trim() || "Jai PDF Tools";
  if (author.length > 120) throw new Error("The comment author must be 120 characters or fewer.");

  const timestamp = new Date();
  const pdfDate = "D:" + timestamp.getUTCFullYear()
    + String(timestamp.getUTCMonth() + 1).padStart(2, "0")
    + String(timestamp.getUTCDate()).padStart(2, "0")
    + String(timestamp.getUTCHours()).padStart(2, "0")
    + String(timestamp.getUTCMinutes()).padStart(2, "0")
    + String(timestamp.getUTCSeconds()).padStart(2, "0") + "Z";
  const annotation = PDFDict.withContext(document.context);
  annotation.set(PDFName.of("Type"), PDFName.of("Annot"));
  annotation.set(PDFName.of("Subtype"), PDFName.of("Text"));
  annotation.set(PDFName.of("Rect"), document.context.obj([x, y, x + iconSize, y + iconSize]));
  annotation.set(PDFName.of("Contents"), PDFHexString.fromText(text));
  annotation.set(PDFName.of("T"), PDFHexString.fromText(author));
  annotation.set(PDFName.of("Name"), PDFName.of("Note"));
  annotation.set(PDFName.of("C"), document.context.obj([1, 0.85, 0.2]));
  annotation.set(PDFName.of("M"), PDFString.of(pdfDate));
  annotation.set(PDFName.of("F"), document.context.obj(4));
  page.node.addAnnot(document.context.register(annotation));
}
