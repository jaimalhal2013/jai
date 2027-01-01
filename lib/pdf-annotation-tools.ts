import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib";
import type { PdfLinkTarget } from "./pdf-link-annotation";

export type PdfHyperlink = {
  pageIndex: number;
  annotationIndex: number;
  url: string | null;
  kind: "web" | "email" | "phone" | "internal" | "other";
  destinationPageNumber: number | null;
};

function normalizeEditableLinkUri(target: Exclude<PdfLinkTarget, { kind: "page" }>): string {
  const value = target.value.trim();
  if (!value) throw new Error("Enter a link destination.");
  if (target.kind === "web") {
    let url: URL;
    try { url = new URL(value); } catch { throw new Error("Enter a valid website URL beginning with http:// or https://."); }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("Website links must use http:// or https://.");
    }
    return url.toString();
  }
  if (target.kind === "email") {
    const address = value.replace(/^mailto:/i, "");
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(address)) {
      throw new Error("Enter a valid email address for the link.");
    }
    return "mailto:" + address;
  }
  const phone = value.replace(/^tel:/i, "").replace(/[\\s().-]/g, "");
  if (!/^\\+?\\d{5,15}$/.test(phone)) {
    throw new Error("Enter a valid phone number with 5 to 15 digits, optionally starting with +.");
  }
  return "tel:" + phone;
}

/** Resolve link annotations without changing the source document. */
export function listPdfHyperlinks(document: PDFDocument): PdfHyperlink[] {
  const links: PdfHyperlink[] = [];
  const pages = document.getPages();
  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const page = pages[pageIndex];
    const annotations = page.node.Annots();
    if (!annotations) continue;
    for (let annotationIndex = 0; annotationIndex < annotations.size(); annotationIndex += 1) {
      const annotation = document.context.lookup(annotations.get(annotationIndex));
      if (!(annotation instanceof PDFDict) ||
          annotation.get(PDFName.of("Subtype"))?.toString() !== "/Link") continue;

      const actionEntry = annotation.get(PDFName.of("A"));
      const action = actionEntry ? document.context.lookup(actionEntry) : undefined;
      const actionType = action instanceof PDFDict
        ? action.get(PDFName.of("S"))?.toString()
        : undefined;
      if (actionType === "/URI" && action instanceof PDFDict) {
        const uri = action.get(PDFName.of("URI"));
        const url = uri instanceof PDFString || uri instanceof PDFHexString
          ? uri.decodeText()
          : null;
        const normalized = (url || "").toLowerCase();
        const kind = normalized.startsWith("mailto:")
          ? "email"
          : normalized.startsWith("tel:")
            ? "phone"
            : normalized.startsWith("http://") || normalized.startsWith("https://")
              ? "web"
              : "other";
        links.push({ pageIndex, annotationIndex, url, kind, destinationPageNumber: null });
      } else {
        const destinationEntry = annotation.get(PDFName.of("Dest")) ??
          (actionType === "/GoTo" && action instanceof PDFDict ? action.get(PDFName.of("D")) : undefined);
        if (destinationEntry) {
          let destination: unknown;
          try { destination = document.context.lookup(destinationEntry); } catch { destination = destinationEntry; }
          let destinationPageNumber: number | null = null;
          if (destination instanceof PDFArray && destination.size() > 0) {
            const pageRef = destination.get(0);
            const foundPage = pages.findIndex(candidate => candidate.ref.toString() === pageRef.toString());
            destinationPageNumber = foundPage >= 0 ? foundPage + 1 : null;
          }
          links.push({ pageIndex, annotationIndex, url: null, kind: "internal", destinationPageNumber });
        } else {
          links.push({ pageIndex, annotationIndex, url: null, kind: "other", destinationPageNumber: null });
        }
      }
    }
  }
  return links;
}

/**
 * Change the URL of an existing web link. Its rectangle, border, flags and
 * all unrelated annotation/action dictionary entries remain untouched.
 */
export function updatePdfHyperlink(
  document: PDFDocument,
  pageIndex: number,
  annotationIndex: number,
  newUrl: string,
): void {
  const normalizedUrl = newUrl.trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(normalizedUrl);
  } catch {
    throw new Error("Enter a valid absolute web address.");
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error("Only HTTP and HTTPS hyperlink addresses are supported.");
  }

  const page = document.getPage(pageIndex);
  const annotations = page.node.Annots();
  if (!annotations || !Number.isInteger(annotationIndex) ||
      annotationIndex < 0 || annotationIndex >= annotations.size()) {
    throw new Error("The selected PDF link could not be found.");
  }
  const annotation = document.context.lookup(annotations.get(annotationIndex));
  if (!(annotation instanceof PDFDict) ||
      annotation.get(PDFName.of("Subtype"))?.toString() !== "/Link") {
    throw new Error("The selected PDF annotation is not a hyperlink.");
  }
  const actionEntry = annotation.get(PDFName.of("A"));
  const action = actionEntry ? document.context.lookup(actionEntry) : undefined;
  if (!(action instanceof PDFDict) ||
      action.get(PDFName.of("S"))?.toString() !== "/URI") {
    throw new Error("Only existing web hyperlinks can be edited; internal destinations are unchanged.");
  }
  action.set(PDFName.of("URI"), PDFString.of(normalizedUrl));
}

/**
 * Retarget an existing link as a website, email, phone or in-document page link.
 * Link rectangles, flags, borders and unrelated annotation properties are preserved.
 */
export function updatePdfHyperlinkTarget(
  document: PDFDocument,
  pageIndex: number,
  annotationIndex: number,
  target: PdfLinkTarget,
): void {
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= document.getPageCount()) {
    throw new Error("The selected PDF page does not exist.");
  }
  const annotations = document.getPage(pageIndex).node.Annots();
  if (!annotations || !Number.isInteger(annotationIndex) || annotationIndex < 0 || annotationIndex >= annotations.size()) {
    throw new Error("The selected PDF link could not be found.");
  }
  const annotation = document.context.lookup(annotations.get(annotationIndex));
  if (!(annotation instanceof PDFDict) || annotation.get(PDFName.of("Subtype"))?.toString() !== "/Link") {
    throw new Error("The selected PDF annotation is not a hyperlink.");
  }
  if (target.kind === "page") {
    if (!Number.isInteger(target.pageNumber) || target.pageNumber < 1 || target.pageNumber > document.getPageCount()) {
      throw new Error("Choose an existing destination page in this PDF.");
    }
    annotation.delete(PDFName.of("A"));
    annotation.set(PDFName.of("Dest"), document.context.obj([
      document.getPage(target.pageNumber - 1).ref,
      PDFName.of("Fit"),
    ]));
    return;
  }

  const uri = normalizeEditableLinkUri(target);
  const actionEntry = annotation.get(PDFName.of("A"));
  const action = actionEntry ? document.context.lookup(actionEntry) : undefined;
  if (action instanceof PDFDict && action.get(PDFName.of("S"))?.toString() === "/URI") {
    action.set(PDFName.of("URI"), PDFString.of(uri));
  } else {
    annotation.delete(PDFName.of("Dest"));
    annotation.set(PDFName.of("A"), document.context.obj({
      Type: PDFName.of("Action"),
      S: PDFName.of("URI"),
      URI: PDFString.of(uri),
    }));
  }
}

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


/**
 * Migrate links from one hostname to another while retaining each URL's
 * scheme, path, query and fragment. Only existing HTTP(S) URI annotations
 * whose hostname matches the source are changed.
 */
export function replacePdfHyperlinkHost(
  document: PDFDocument,
  oldHostInput: string,
  newHostInput: string,
): number {
  function parseHost(value: string, label: string): URL {
    const trimmed = value.trim();
    if (!trimmed) throw new Error(`Enter the ${label} domain.`);
    let parsed: URL;
    try {
      parsed = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    } catch {
      throw new Error(`Enter a valid ${label} domain.`);
    }
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
        parsed.username || parsed.password || parsed.pathname !== "/" ||
        parsed.search || parsed.hash) {
      throw new Error(`Enter only a domain name for the ${label} domain.`);
    }
    return parsed;
  }

  const oldHost = parseHost(oldHostInput, "current");
  const newHost = parseHost(newHostInput, "replacement");
  if (oldHost.hostname.toLowerCase() === newHost.hostname.toLowerCase() &&
      oldHost.port === newHost.port) {
    throw new Error("The current and replacement domains must be different.");
  }

  let updated = 0;
  for (const link of listPdfHyperlinks(document)) {
    if (link.kind !== "web" || !link.url) continue;
    let url: URL;
    try {
      url = new URL(link.url);
    } catch {
      continue;
    }
    if ((url.protocol !== "http:" && url.protocol !== "https:") ||
        url.hostname.toLowerCase() !== oldHost.hostname.toLowerCase() ||
        (oldHost.port && url.port !== oldHost.port)) continue;

    url.host = newHost.host;
    const page = document.getPage(link.pageIndex);
    const annotations = page.node.Annots();
    if (!annotations || link.annotationIndex >= annotations.size()) continue;
    const annotation = document.context.lookup(annotations.get(link.annotationIndex));
    if (!(annotation instanceof PDFDict)) continue;
    const actionEntry = annotation.get(PDFName.of("A"));
    const action = actionEntry ? document.context.lookup(actionEntry) : undefined;
    if (!(action instanceof PDFDict) ||
        action.get(PDFName.of("S"))?.toString() !== "/URI") continue;
    action.set(PDFName.of("URI"), PDFString.of(url.toString()));
    updated += 1;
  }
  return updated;
}
