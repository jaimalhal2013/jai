import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFString } from "pdf-lib";

export type PdfPageLabelStyle = "D" | "R" | "r" | "A" | "a";

/**
 * Apply one continuous page-label sequence to the document.
 * PDF page labels are stored in the catalog number tree and do not alter
 * visible page content or the physical page numbering.
 */
export function setPdfPageLabels(
  document: PDFDocument,
  options: { style: PdfPageLabelStyle; prefix?: string; startAt?: number },
): void {
  const { style } = options;
  if (!["D", "R", "r", "A", "a"].includes(style)) {
    throw new Error("Choose a supported page-label style.");
  }
  const startAt = options.startAt ?? 1;
  if (!Number.isSafeInteger(startAt) || startAt < 1 || startAt > 999999) {
    throw new Error("The starting page-label number must be between 1 and 999999.");
  }
  const prefix = options.prefix ?? "";
  if (prefix.length > 120) {
    throw new Error("The page-label prefix must be 120 characters or fewer.");
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(prefix)) {
    throw new Error("The page-label prefix contains unsupported control characters.");
  }

  const context = document.context;
  const label = PDFDict.withContext(context);
  label.set(PDFName.of("S"), PDFName.of(style));
  label.set(PDFName.of("St"), PDFNumber.of(startAt));
  if (prefix) label.set(PDFName.of("P"), PDFString.of(prefix));

  const numbers = PDFArray.withContext(context);
  numbers.push(PDFNumber.of(0));
  numbers.push(label);
  const numberTree = PDFDict.withContext(context);
  numberTree.set(PDFName.of("Nums"), numbers);
  document.catalog.set(PDFName.of("PageLabels"), context.register(numberTree));
}
