import { PDFArray, PDFDict, PDFDocument, PDFName, PDFPage } from "pdf-lib";

/**
 * pdf-lib copies page annotations but may clone their internal destinations as
 * detached page dictionaries. Read destinations from the original annotations
 * and write the corresponding output-page refs into the copied annotations.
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

  const copiedPageRefs = new Map<string, PDFPage["ref"]>();
  sourcePageIndices.forEach((sourceIndex, copiedIndex) => {
    const sourcePage = source.getPage(sourceIndex);
    if (!copiedPageRefs.has(sourcePage.ref.toString())) {
      copiedPageRefs.set(sourcePage.ref.toString(), copiedPages[copiedIndex].ref);
    }
  });

  const getGoToDestination = (document: PDFDocument, annotation: PDFDict): PDFArray | undefined => {
    const direct = annotation.get(PDFName.of("Dest"));
    if (direct) {
      const destination = document.context.lookup(direct);
      if (destination instanceof PDFArray) return destination;
    }

    const actionRef = annotation.get(PDFName.of("A"));
    if (!actionRef) return undefined;
    const action = document.context.lookup(actionRef);
    if (!(action instanceof PDFDict) || action.get(PDFName.of("S"))?.toString() !== "/GoTo") {
      return undefined;
    }
    const actionDestination = action.get(PDFName.of("D"));
    if (!actionDestination) return undefined;
    const destination = document.context.lookup(actionDestination);
    return destination instanceof PDFArray ? destination : undefined;
  };

  let updated = 0;
  sourcePageIndices.forEach((sourceIndex, copiedIndex) => {
    const sourceAnnotations = source.getPage(sourceIndex).node.Annots();
    const copiedAnnotations = copiedPages[copiedIndex].node.Annots();
    if (!sourceAnnotations || !copiedAnnotations) return;

    const annotationCount = Math.min(sourceAnnotations.size(), copiedAnnotations.size());
    for (let annotationIndex = 0; annotationIndex < annotationCount; annotationIndex++) {
      const sourceAnnotation = source.context.lookup(sourceAnnotations.get(annotationIndex));
      const copiedAnnotation = target.context.lookup(copiedAnnotations.get(annotationIndex));
      if (!(sourceAnnotation instanceof PDFDict) || !(copiedAnnotation instanceof PDFDict)) continue;

      const sourceDestination = getGoToDestination(source, sourceAnnotation);
      if (!sourceDestination) continue;
      const sourcePageRef = sourceDestination.get(0)?.toString();
      if (!sourcePageRef) continue;
      const replacement = copiedPageRefs.get(sourcePageRef);
      if (!replacement) continue;

      const copiedDestination = getGoToDestination(target, copiedAnnotation);
      if (!copiedDestination) continue;
      copiedDestination.set(0, replacement);
      updated++;
    }
  });

  return updated;
}
