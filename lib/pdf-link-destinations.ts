import { PDFArray, PDFDict, PDFDocument, PDFName, PDFPage } from "pdf-lib";

/**
 * pdf-lib copies page dictionaries but direct destinations inside copied link
 * annotations can continue pointing at detached clones of the source pages.
 * Repoint explicit internal destinations to the corresponding pages that were
 * actually added to the output document.
 *
 * If a source page is included more than once, the first copied occurrence is
 * used as the destination for links to that source page.
 */
export function remapCopiedPageInternalLinks(
  source: PDFDocument,
  target: PDFDocument,
  sourcePageIndices: number[],
  copiedPages: PDFPage[],
): number {
  if (sourcePageIndices.length !== copiedPages.length) {
    throw new Error("Source page indices and copied pages must have matching lengths.");
  }

  const copiedPageRefs = new Map<string, ReturnType<PDFPage["ref"]["toString"]>>();
  sourcePageIndices.forEach((sourceIndex, copiedIndex) => {
    const sourcePage = source.getPage(sourceIndex);
    const copiedPage = copiedPages[copiedIndex];
    if (!copiedPageRefs.has(sourcePage.ref.toString())) {
      copiedPageRefs.set(sourcePage.ref.toString(), copiedPage.ref);
    }
  });

  let updated = 0;
  for (const copiedPage of copiedPages) {
    const annotations = copiedPage.node.Annots();
    if (!annotations) continue;

    for (let index = 0; index < annotations.size(); index++) {
      const annotation = target.context.lookup(annotations.get(index));
      if (!(annotation instanceof PDFDict)) continue;

      const directDestination = annotation.get(PDFName.of("Dest"));
      if (directDestination) {
        const destination = target.context.lookup(directDestination);
        if (destination instanceof PDFArray) {
          const sourcePageRef = destination.get(0);
          const replacement = copiedPageRefs.get(sourcePageRef.toString());
          if (replacement) {
            destination.set(0, replacement);
            updated++;
          }
        }
      }

      const actionRef = annotation.get(PDFName.of("A"));
      if (actionRef) {
        const action = target.context.lookup(actionRef);
        if (!(action instanceof PDFDict) || action.get(PDFName.of("S"))?.toString() !== "/GoTo") continue;
        const actionDestinationRef = action.get(PDFName.of("D"));
        if (!actionDestinationRef) continue;
        const destination = target.context.lookup(actionDestinationRef);
        if (!(destination instanceof PDFArray)) continue;
        const sourcePageRef = destination.get(0);
        const replacement = copiedPageRefs.get(sourcePageRef.toString());
        if (replacement) {
          destination.set(0, replacement);
          updated++;
        }
      }
    }
  }
  return updated;
}
