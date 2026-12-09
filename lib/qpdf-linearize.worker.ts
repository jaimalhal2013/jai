import createModule from "@soulehshaikh99/qpdf-wasm";
import { hasLinearizationDictionary } from "./qpdf-linearize";

const wasmUrl = new URL("@soulehshaikh99/qpdf-wasm/dist/qpdf.wasm", import.meta.url).href;
type WorkerMessage = { file: File; options?: { linearize?: boolean; optimizeImages?: boolean; jpegQuality?: number; repair?: boolean } };
type WorkerReply = { bytes?: ArrayBuffer; warnings?: boolean; error?: string };

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerMessage>) => void) | null;
  postMessage: (message: WorkerReply, transfer?: Transferable[]) => void;
};

workerScope.onmessage = async ({ data }) => {
  let qpdf: any = null;
  let mounted = false;
  try {
    if (!(data.file instanceof Blob)) throw new Error("Choose a valid PDF file.");
    if (data.file.size > 100 * 1024 * 1024) {
      throw new Error("QPDF optimization currently supports PDFs up to 100 MB. Split or reduce this file first.");
    }
    const options = data.options || {};
    const jpegQuality = Math.max(1, Math.min(100, Math.round(options.jpegQuality || 75)));
    qpdf = await createModule({ locateFile: () => wasmUrl, noInitialRun: true });
    qpdf.FS.mkdir("/in");
    qpdf.FS.mount(qpdf.WORKERFS, { blobs: [{ name: "input.pdf", data: data.file }] }, "/in");
    mounted = true;

    const args = ["/in/input.pdf"];
    if (options.repair) {
      args.push("--preserve-unreferenced");
    } else {
      args.push("--object-streams=generate", "--compress-streams=y", "--recompress-flate", "--compression-level=9");
      if (options.optimizeImages) args.push("--optimize-images", `--jpeg-quality=${jpegQuality}`);
      if (options.linearize) args.push("--linearize");
    }
    args.push("/out.pdf");
    const exitCode = qpdf.callMain(args);
    if (exitCode !== 0 && exitCode !== 3) {
      throw new Error(options.repair ? "QPDF could not recover this file. Try raster recovery if PDF.js can still read its pages, or unlock it first." : "QPDF could not optimize this file. If it is password-protected, unlock it first; if damaged, try Repair PDF.");
    }

    const bytes = qpdf.FS.readFile("/out.pdf").slice();
    if (bytes.length < 5 || new TextDecoder("latin1").decode(bytes.subarray(0, 5)) !== "%PDF-") throw new Error("QPDF returned an invalid PDF output.");
    if (options.linearize && !hasLinearizationDictionary(bytes)) throw new Error("QPDF returned a file without a valid Fast Web View linearization marker.");
    workerScope.postMessage({ bytes: bytes.buffer, warnings: exitCode === 3 }, [bytes.buffer]);
  } catch (error) {
    workerScope.postMessage({
      error: error instanceof Error ? error.message : "Could not process this PDF with QPDF.",
    });
  } finally {
    if (qpdf) {
      try { if (mounted) qpdf.FS.unmount("/in"); } catch {}
      try { qpdf.FS.unlink("/out.pdf"); } catch {}
    }
  }
};
