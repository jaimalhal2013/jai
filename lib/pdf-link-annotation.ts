import { PDFDict, PDFDocument, PDFName, PDFString } from "pdf-lib";

export type PdfLinkTarget =
  | { kind: "web"; value: string }
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string }
  | { kind: "page"; pageNumber: number };

export type PdfLinkRect = [number, number, number, number];

function validateRect(rect: PdfLinkRect, width: number, height: number): void {
  if (rect.some(value => !Number.isFinite(value))) {
    throw new Error("Link placement coordinates must be finite numbers.");
  }
  const [left, bottom, right, top] = rect;
  if (left < 0 || bottom < 0 || right > width || top > height || right - left < 1 || top - bottom < 1) {
    throw new Error("The link area must have positive size and fit inside the selected PDF page.");
  }
}

export function normalizePdfLinkUri(target: Exclude<PdfLinkTarget, { kind: "page" }>): string {
  const value = target.value.trim();
  if (!value) throw new Error("Enter a link destination.");

  if (target.kind === "web") {
    let url: URL;
    try { url = new URL(value); } catch { throw new Error("Enter a valid website URL beginning with http:// or https://."); }
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("Website links must use http:// or https://.");
    }
    return url.toString();
  }

  if (target.kind === "email") {
    const address = value.replace(/^mailto:/i, "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      throw new Error("Enter a valid email address for the link.");
    }
    return "mailto:" + address;
  }

  if (target.kind === "phone") {
    const phone = value.replace(/^tel:/i, "").replace(/[\s().-]/g, "");
    if (!/^\+?\d{5,15}$/.test(phone)) {
      throw new Error("Enter a valid phone number with 5 to 15 digits, optionally starting with +.");
    }
    return "tel:" + phone;
  }

  throw new Error("Unsupported link type.");
}

export function addPdfLinkAnnotation(
  document: PDFDocument,
  sourcePageIndex: number,
  rect: PdfLinkRect,
  target: PdfLinkTarget,
): void {
  if (!Number.isInteger(sourcePageIndex) || sourcePageIndex < 0 || sourcePageIndex >= document.getPageCount()) {
    throw new Error("The selected page does not exist in this PDF.");
  }
  const page = document.getPage(sourcePageIndex);
  const { width, height } = page.getSize();
  validateRect(rect, width, height);

  let annotation: PDFDict;
  if (target.kind === "page") {
    if (!Number.isInteger(target.pageNumber) || target.pageNumber < 1 || target.pageNumber > document.getPageCount()) {
      throw new Error("Choose an existing destination page in this PDF.");
    }
    const destinationPage = document.getPage(target.pageNumber - 1);
    annotation = document.context.obj({
      Type: PDFName.of("Annot"),
      Subtype: PDFName.of("Link"),
      Rect: document.context.obj(rect),
      Border: document.context.obj([0, 0, 0]),
      Dest: document.context.obj([destinationPage.ref, PDFName.of("Fit")]),
    });
  } else {
    annotation = document.context.obj({
      Type: PDFName.of("Annot"),
      Subtype: PDFName.of("Link"),
      Rect: document.context.obj(rect),
      Border: document.context.obj([0, 0, 0]),
      A: {
        Type: PDFName.of("Action"),
        S: PDFName.of("URI"),
        URI: PDFString.of(normalizePdfLinkUri(target)),
      },
    });
  }

  page.node.addAnnot(document.context.register(annotation));
}
