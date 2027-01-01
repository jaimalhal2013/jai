import { PDFDocument, PDFName, PDFNumber, PDFString } from "pdf-lib";

export type PdfInkPoint = { x: number; y: number };

export type PdfInkOptions = {
  color?: string;
  width?: number;
  opacity?: number;
  author?: string;
};

export function validatePdfInkStroke(
  points: PdfInkPoint[],
  pageWidth: number,
  pageHeight: number,
  width = 2,
  pageOriginX = 0,
  pageOriginY = 0,
): PdfInkPoint[] {
  if (!Number.isFinite(pageWidth) || !Number.isFinite(pageHeight) || pageWidth <= 0 || pageHeight <= 0) {
    throw new Error("PDF page dimensions must be positive finite numbers.");
  }
  if (!Number.isFinite(width) || width <= 0 || width > 100) {
    throw new Error("Drawing width must be greater than zero and at most 100 points.");
  }
  if (!Array.isArray(points) || points.length < 2) {
    throw new Error("Draw a continuous stroke with at least two points.");
  }

  let travelled = 0;
  const validated = points.map(point => {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new Error("Drawing coordinates must be finite numbers.");
    }
    if (point.x < pageOriginX || point.y < pageOriginY ||
        point.x > pageOriginX + pageWidth || point.y > pageOriginY + pageHeight) {
      throw new Error("The drawing must stay inside the selected PDF page.");
    }
    return { x: point.x, y: point.y };
  });
  for (let index = 1; index < validated.length; index += 1) {
    travelled += Math.hypot(
      validated[index].x - validated[index - 1].x,
      validated[index].y - validated[index - 1].y,
    );
  }
  if (travelled < 1) throw new Error("Draw a longer stroke on the PDF page.");
  return validated;
}

export function addPdfInkAnnotation(
  document: PDFDocument,
  pageIndex: number,
  points: PdfInkPoint[],
  options: PdfInkOptions = {},
): void {
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= document.getPageCount()) {
    throw new Error("The selected PDF page does not exist.");
  }
  const color = options.color ?? "#202124";
  const width = options.width ?? 2;
  const opacity = options.opacity ?? 1;
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Choose a valid six-digit drawing color.");
  if (!Number.isFinite(opacity) || opacity <= 0 || opacity > 1) {
    throw new Error("Drawing opacity must be greater than zero and at most one.");
  }

  const page = document.getPage(pageIndex);
  const mediaBox = page.getMediaBox();
  const pageWidth = mediaBox.width;
  const pageHeight = mediaBox.height;
  const pageOriginX = mediaBox.x;
  const pageOriginY = mediaBox.y;
  const validated = validatePdfInkStroke(points, pageWidth, pageHeight, width, pageOriginX, pageOriginY);
  const half = width / 2;
  const left = Math.max(pageOriginX, Math.min(...validated.map(point => point.x)) - half);
  const bottom = Math.max(pageOriginY, Math.min(...validated.map(point => point.y)) - half);
  const right = Math.min(pageOriginX + pageWidth, Math.max(...validated.map(point => point.x)) + half);
  const top = Math.min(pageOriginY + pageHeight, Math.max(...validated.map(point => point.y)) + half);
  const rgb = [
    parseInt(color.slice(1, 3), 16) / 255,
    parseInt(color.slice(3, 5), 16) / 255,
    parseInt(color.slice(5, 7), 16) / 255,
  ];
  const path = validated.flatMap(point => [point.x, point.y]);
  const annotation = document.context.obj({
    Type: PDFName.of("Annot"),
    Subtype: PDFName.of("Ink"),
    Rect: document.context.obj([left, bottom, right, top]),
    InkList: document.context.obj([path]),
    C: document.context.obj(rgb),
    CA: PDFNumber.of(opacity),
    BS: {
      Type: PDFName.of("Border"),
      W: PDFNumber.of(width),
      S: PDFName.of("S"),
    },
    Contents: PDFString.of("Freehand drawing"),
    T: PDFString.of(options.author?.trim() || "PDFly"),
  });

  page.node.addAnnot(document.context.register(annotation));
}
