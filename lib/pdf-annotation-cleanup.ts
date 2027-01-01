import { PDFDict, PDFDocument, PDFName } from "pdf-lib";

export type PdfAnnotationCategory =
  | "markup"
  | "comments"
  | "links"
  | "forms"
  | "drawings"
  | "stamps"
  | "other";

export type PdfAnnotationRemovalSelection = PdfAnnotationCategory[] | "all";

const CATEGORY_SUBTYPES: Record<PdfAnnotationCategory, Set<string>> = {
  markup: new Set(["/Highlight", "/Underline", "/StrikeOut", "/Squiggly"]),
  comments: new Set(["/Text", "/FreeText", "/Caret", "/Popup"]),
  links: new Set(["/Link"]),
  forms: new Set(["/Widget"]),
  drawings: new Set(["/Ink", "/Line", "/Square", "/Circle", "/Polygon", "/PolyLine"]),
  stamps: new Set(["/Stamp"]),
  other: new Set([
    "/FileAttachment", "/Sound", "/Movie", "/Screen", "/3D",
    "/Redact", "/PrinterMark", "/TrapNet",
  ]),
};

const KNOWN_SUBTYPES = new Set(Object.values(CATEGORY_SUBTYPES).reduce<string[]>((all, values) => all.concat(Array.from(values)), []));

export function removePdfAnnotationsByCategory(
  document: PDFDocument,
  selection: PdfAnnotationRemovalSelection = "all",
): number {
  if (selection !== "all" && (
    !Array.isArray(selection) ||
    selection.length === 0 ||
    selection.some(category => !Object.prototype.hasOwnProperty.call(CATEGORY_SUBTYPES, category))
  )) {
    throw new Error("Choose at least one valid annotation category, or choose all annotations.");
  }

  const selectedSubtypes = selection === "all"
    ? null
    : new Set(selection.reduce<string[]>((all, category) => all.concat(Array.from(CATEGORY_SUBTYPES[category])), []));

  let removed = 0;
  for (const page of document.getPages()) {
    const annotations = page.node.Annots();
    if (!annotations) continue;
    for (let index = annotations.size() - 1; index >= 0; index -= 1) {
      const annotation = document.context.lookup(annotations.get(index));
      if (!(annotation instanceof PDFDict)) continue;
      const subtype = annotation.get(PDFName.of("Subtype"))?.toString() ?? "";
      const matches = selection === "all"
        ? true
        : selectedSubtypes?.has(subtype) === true ||
          (selection.includes("other") && !KNOWN_SUBTYPES.has(subtype));
      if (matches) {
        annotations.remove(index);
        removed += 1;
      }
    }
    if (annotations.size() === 0) page.node.delete(PDFName.of("Annots"));
  }
  return removed;
}
