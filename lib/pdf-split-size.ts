import { PDFDocument } from "pdf-lib";

/**
 * Build contiguous page groups whose serialized PDF outputs stay within a
 * target size. Page sizes are measured after copying, not estimated from the
 * source file's byte count (which is not proportional to copied output size).
 */
export async function buildPdfSizeGroups(
  source: PDFDocument,
  maxBytes: number,
  onProgress?: (completedPages: number, totalPages: number) => void,
): Promise<number[][]> {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw new Error("The maximum output size must be a positive number of bytes.");
  }
  const pageCount = source.getPageCount();
  if (!pageCount) throw new Error("The source PDF does not contain any pages.");

  const groups: number[][] = [];
  let current: number[] = [];

  const measure = async (indices: number[]): Promise<number> => {
    const candidate = await PDFDocument.create();
    (await candidate.copyPages(source, indices)).forEach(page => candidate.addPage(page));
    return (await candidate.save()).byteLength;
  };

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    const trial = [...current, pageIndex];
    const trialBytes = await measure(trial);
    if (trialBytes <= maxBytes) {
      current = trial;
    } else {
      if (current.length) groups.push(current);
      const singlePageBytes = await measure([pageIndex]);
      if (singlePageBytes > maxBytes) {
        throw new Error(
          "Page " + (pageIndex + 1) + " alone requires " + singlePageBytes +
          " bytes, which exceeds the selected " + maxBytes +
          "-byte limit. Increase the maximum size to include this page.",
        );
      }
      current = [pageIndex];
    }
    onProgress?.(pageIndex + 1, pageCount);
  }

  if (current.length) groups.push(current);
  return groups;
}
