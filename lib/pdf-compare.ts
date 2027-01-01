export type PdfPixelComparisonResult = {
  pixels: Uint8ClampedArray;
  changedPixels: number;
  totalPixels: number;
  changedPercentage: number;
};

export function comparePdfPixelBuffers(
  versionA: Uint8ClampedArray,
  versionB: Uint8ClampedArray,
  threshold = 36,
): PdfPixelComparisonResult {
  if (!(versionA instanceof Uint8ClampedArray) || !(versionB instanceof Uint8ClampedArray)) {
    throw new Error("PDF comparison expects RGBA pixel buffers.");
  }
  if (versionA.length !== versionB.length) {
    throw new Error("PDF comparison pixel buffers must have equal lengths.");
  }
  if (versionA.length === 0 || versionA.length % 4 !== 0) {
    throw new Error("PDF comparison pixel buffers must contain complete RGBA pixels.");
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 255) {
    throw new Error("Pixel difference threshold must be between 0 and 255.");
  }

  const pixels = new Uint8ClampedArray(versionA.length);
  const totalPixels = versionA.length / 4;
  let changedPixels = 0;

  for (let index = 0; index < versionA.length; index += 4) {
    const delta = Math.max(
      Math.abs(versionA[index] - versionB[index]),
      Math.abs(versionA[index + 1] - versionB[index + 1]),
      Math.abs(versionA[index + 2] - versionB[index + 2]),
    );
    if (delta > threshold) {
      changedPixels += 1;
      pixels[index] = 220;
      pixels[index + 1] = 35;
      pixels[index + 2] = 55;
      pixels[index + 3] = 210;
    } else {
      const gray = Math.round((versionA[index] + versionA[index + 1] + versionA[index + 2]) / 3);
      pixels[index] = gray;
      pixels[index + 1] = gray;
      pixels[index + 2] = gray;
      pixels[index + 3] = 70;
    }
  }

  return {
    pixels,
    changedPixels,
    totalPixels,
    changedPercentage: changedPixels / totalPixels * 100,
  };
}
