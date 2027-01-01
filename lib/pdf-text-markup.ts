import { PDFDocument, PDFName, PDFNumber, PDFString } from "pdf-lib";

export type PdfTextMarkupKind = "highlight" | "underline" | "strikeout";
export type PdfTextMarkupItem = { str?: unknown; transform?: ArrayLike<number>; width?: unknown; height?: unknown; size?: unknown };
export type PdfTextMarkupGeometry = {
  rect: [number, number, number, number];
  quadPoints: [number, number, number, number, number, number, number, number];
};

const MARKUP_SUBTYPE: Record<PdfTextMarkupKind, string> = {
  highlight: "Highlight",
  underline: "Underline",
  strikeout: "StrikeOut",
};

function finitePositive(value: unknown, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

export function getPdfTextMarkupGeometry(item: PdfTextMarkupItem, pageWidth: number, pageHeight: number): PdfTextMarkupGeometry {
  if (!Number.isFinite(pageWidth) || !Number.isFinite(pageHeight) || pageWidth <= 0 || pageHeight <= 0) {
    throw new Error("PDF page dimensions must be positive finite numbers.");
  }
  const transform = item.transform;
  if (!transform || transform.length < 6) throw new Error("The selected PDF text does not contain usable text coordinates.");
  const originX = Number(transform[4]);
  const baselineY = Number(transform[5]);
  if (!Number.isFinite(originX) || !Number.isFinite(baselineY)) throw new Error("The selected PDF text has invalid coordinates.");

  const fontHeight = finitePositive(item.height, finitePositive(item.size, Math.abs(Number(transform[3])) || 10));
  const text = String(item.str ?? "");
  const textWidth = finitePositive(item.width, Math.max(fontHeight * 0.5, text.length * fontHeight * 0.5));
  const left = Math.max(0, Math.min(pageWidth, originX));
  const right = Math.max(0, Math.min(pageWidth, originX + textWidth));
  const bottom = Math.max(0, Math.min(pageHeight, baselineY - fontHeight * 0.22));
  const top = Math.max(0, Math.min(pageHeight, baselineY + fontHeight * 0.78));
  if (right - left < 1 || top - bottom < 1) throw new Error("The selected PDF text falls outside the visible page area.");

  return {
    rect: [left, bottom, right, top],
    quadPoints: [left, top, right, top, left, bottom, right, bottom],
  };
}

export function addPdfTextMarkupAnnotation(
  document: PDFDocument,
  pageIndex: number,
  item: PdfTextMarkupItem,
  kind: PdfTextMarkupKind,
  color = "#fff176",
  author = "PDFly",
): PdfTextMarkupGeometry {
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= document.getPageCount()) {
    throw new Error("The selected page does not exist in this PDF.");
  }
  if (!Object.prototype.hasOwnProperty.call(MARKUP_SUBTYPE, kind)) throw new Error("Choose highlight, underline or strikeout markup.");
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Choose a valid six-digit markup color.");

  const page = document.getPage(pageIndex);
  const { width, height } = page.getSize();
  const geometry = getPdfTextMarkupGeometry(item, width, height);
  const rgb = [
    parseInt(color.slice(1, 3), 16) / 255,
    parseInt(color.slice(3, 5), 16) / 255,
    parseInt(color.slice(5, 7), 16) / 255,
  ];
  const text = String(item.str ?? "").trim();
  const annotation = document.context.obj({
    Type: PDFName.of("Annot"),
    Subtype: PDFName.of(MARKUP_SUBTYPE[kind]),
    Rect: document.context.obj(geometry.rect),
    QuadPoints: document.context.obj(geometry.quadPoints),
    C: document.context.obj(rgb),
    CA: PDFNumber.of(kind === "highlight" ? 0.32 : 1),
    Contents: PDFString.of(text ? kind + ": " + text : kind + " annotation"),
    T: PDFString.of(author || "PDFly"),
    Border: document.context.obj([0, 0, 0]),
  });
  page.node.addAnnot(document.context.register(annotation));
  return geometry;
}
