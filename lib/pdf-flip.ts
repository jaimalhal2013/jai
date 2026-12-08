export type PdfFlipDirection = "horizontal" | "vertical";

export type PdfFlipTransform = {
  translateX: number;
  translateY: number;
  scaleX: -1 | 1;
  scaleY: -1 | 1;
};

export function getPdfFlipTransform(
  direction: PdfFlipDirection,
  width: number,
  height: number,
): PdfFlipTransform {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Page dimensions must be positive finite numbers.");
  }
  if (direction === "horizontal") {
    return { translateX: width, translateY: 0, scaleX: -1, scaleY: 1 };
  }
  if (direction === "vertical") {
    return { translateX: 0, translateY: height, scaleX: 1, scaleY: -1 };
  }
  throw new Error("Choose horizontal or vertical flipping.");
}
