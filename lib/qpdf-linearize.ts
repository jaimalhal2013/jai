export function hasLinearizationDictionary(bytes: Uint8Array): boolean {
  if (!bytes.byteLength) return false;
  // A PDF linearization dictionary must be the first indirect object. Checking
  // for the token anywhere in the header lets comments or unrelated objects
  // produce a false positive, so validate the required dictionary entries.
  const header = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
  const firstObject = header.match(/(?:^|\\s)\\d+\\s+\\d+\\s+obj\\b([\\s\\S]*?)\\bendobj\\b/);
  if (!firstObject) return false;
  const dictionary = firstObject[1].match(/<<([\\s\\S]*?)>>/);
  if (!dictionary) return false;
  const body = dictionary[1];
  const number = (key: string) => {
    const match = body.match(new RegExp("(?:^|\\\\s)/" + key + "\\\\s+([0-9]+(?:\\\\.[0-9]+)?)"));
    return match ? Number(match[1]) : NaN;
  };
  if (number("Linearized") !== 1) return false;
  for (const key of ["L", "O", "E", "N", "T"]) {
    const value = number(key);
    if (!Number.isSafeInteger(value) || value <= 0) return false;
  }
  const hint = body.match(/(?:^|\\s)\\/H\\s*\\[\\s*(\\d+)\\s+(\\d+)\\s*\\]/);
  return Boolean(hint && Number(hint[1]) > 0 && Number(hint[2]) > 0);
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
