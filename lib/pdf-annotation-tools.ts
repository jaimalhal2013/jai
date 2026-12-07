import { PDFDict, PDFDocument, PDFName } from "pdf-lib";

/**
 * Remove only link annotations, preserving comments, form widgets, stamps,
 * highlights and other page annotations.
 */
export function removePdfHyperlinks(document: PDFDocument): number {
  let removed = 0;
  for (const page of document.getPages()) {
    const annotations = page.node.Annots();
    if (!annotations) continue;
    for (let index = annotations.size() - 1; index >= 0; index -= 1) {
      const annotation = document.context.lookup(annotations.get(index));
      if (
        annotation instanceof PDFDict &&
        annotation.get(PDFName.of("Subtype"))?.toString() === "/Link"
      ) {
        annotations.remove(index);
        removed += 1;
      }
    }
    if (annotations.size() === 0) page.node.delete(PDFName.of("Annots"));
  }
  return removed;
}
