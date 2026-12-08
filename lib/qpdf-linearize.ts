export function hasLinearizationDictionary(bytes: Uint8Array): boolean {
  if (!bytes.byteLength) return false;
  const header = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 1024)));
  return header.includes("/Linearized");
}

export type PdfQpdfResult = {
  bytes: Uint8Array;
  warnings: boolean;
};

export type PdfQpdfOptions = {
  linearize?: boolean;
  optimizeImages?: boolean;
  jpegQuality?: number;
  repair?: boolean;
};

export function runQpdfOperation(file: File, options: PdfQpdfOptions = {}): Promise<PdfQpdfResult> {
  if (typeof Worker === "undefined") {
    return Promise.reject(new Error("This browser does not support background PDF optimization."));
  }
  const worker = new Worker(new URL("./qpdf-linearize.worker.ts", import.meta.url), { type: "module" });
  return new Promise<PdfQpdfResult>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<{ bytes?: ArrayBuffer; warnings?: boolean; error?: string }>) => {
      if (event.data.error) {
        reject(new Error(event.data.error));
        return;
      }
      if (!event.data.bytes) {
        reject(new Error("QPDF did not return a processed PDF."));
        return;
      }
      resolve({ bytes: new Uint8Array(event.data.bytes), warnings: Boolean(event.data.warnings) });
    };
    worker.onerror = event => reject(new Error(event.message || "The PDF optimization worker failed."));
    worker.postMessage({ file, options });
  }).finally(() => worker.terminate());
}

export function optimizePdfForWeb(file: File): Promise<PdfQpdfResult> {
  return runQpdfOperation(file, { linearize: true });
}

export function compressPdfPreservingContent(file: File, jpegQuality: number): Promise<PdfQpdfResult> {
  return runQpdfOperation(file, { optimizeImages: true, jpegQuality });
}

export function repairPdfWithQpdf(file: File): Promise<PdfQpdfResult> {
  return runQpdfOperation(file, { repair: true });
}
