export type PdfRedactionRectangle = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PdfRedactionPageBounds = [number, number, number, number];

export function validatePdfRedactionRectangle(
  rectangle: PdfRedactionRectangle,
  pageBounds: PdfRedactionPageBounds,
): PdfRedactionRectangle {
  if (!Array.isArray(pageBounds) || pageBounds.length !== 4 || pageBounds.some(value => !Number.isFinite(value))) {
    throw new Error("The selected PDF page has invalid visible bounds.");
  }
  const [left, bottom, right, top] = pageBounds;
  if (right <= left || top <= bottom) {
    throw new Error("The selected PDF page has invalid visible bounds.");
  }
  const values = [rectangle?.x, rectangle?.y, rectangle?.width, rectangle?.height];
  if (values.some(value => !Number.isFinite(value))) {
    throw new Error("Redaction coordinates and dimensions must be finite numbers.");
  }
  if (rectangle.width <= 0 || rectangle.height <= 0) {
    throw new Error("Redaction width and height must be greater than zero.");
  }
  const selectionRight = rectangle.x + rectangle.width;
  const selectionTop = rectangle.y + rectangle.height;
  if (
    rectangle.x < left || rectangle.y < bottom ||
    selectionRight > right || selectionTop > top
  ) {
    throw new Error("The redaction area must fit completely inside the visible page.");
  }
  return {
    x: rectangle.x,
    y: rectangle.y,
    width: rectangle.width,
    height: rectangle.height,
  };
}
