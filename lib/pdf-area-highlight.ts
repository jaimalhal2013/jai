import { PDFDocument, rgb } from "pdf-lib";

export type PdfAreaHighlightRect = [number, number, number, number];

export function validatePdfAreaHighlightRect(
  rect: PdfAreaHighlightRect,
  pageWidth: number,
  pageHeight: number,
): PdfAreaHighlightRect {
  if (!Number.isFinite(pageWidth) || !Number.isFinite(pageHeight) || pageWidth <= 0 || pageHeight <= 0) {
    throw new Error("PDF page dimensions must be positive finite numbers.");
  }
  if (rect.some(value => !Number.isFinite(value))) {
    throw new Error("Highlight coordinates must be finite numbers.");
  }
  const [left, bottom, right, top] = rect;
  if (left < 0 || bottom < 0 || right > pageWidth || top > pageHeight || right - left < 1 || top - bottom < 1) {
    throw new Error("The highlight area must have positive size and fit inside the selected PDF page.");
  }
  return rect;
}

export function addPdfAreaHighlight(
  document: PDFDocument,
  pageIndex: number,
  rect: PdfAreaHighlightRect,
  color = "#fff176",
  opacity = 0.35,
): void {
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= document.getPageCount()) {
    throw new Error("The selected page does not exist in this PDF.");
  }
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Choose a valid six-digit highlight color.");
  if (!Number.isFinite(opacity) || opacity <= 0 || opacity > 1) throw new Error("Highlight opacity must be greater than zero and at most one.");

  const page = document.getPage(pageIndex);
  const { width, height } = page.getSize();
  const [left, bottom, right, top] = validatePdfAreaHighlightRect(rect, width, height);
  page.drawRectangle({
    x: left,
    y: bottom,
    width: right - left,
    height: top - bottom,
    color: rgb(
      parseInt(color.slice(1, 3), 16) / 255,
      parseInt(color.slice(3, 5), 16) / 255,
      parseInt(color.slice(5, 7), 16) / 255,
    ),
    opacity,
    borderWidth: 0,
  });
}
