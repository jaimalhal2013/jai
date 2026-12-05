import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const source = resolve("node_modules/pdfjs-dist/build/pdf.worker.min.mjs");
const destination = resolve("public/pdf.worker.min.mjs");

if (!existsSync(source)) {
  throw new Error("PDF.js worker not found. Run npm install before starting or building the app.");
}

mkdirSync(dirname(destination), { recursive: true });
copyFileSync(source, destination);
console.log("Copied PDF.js worker to public/pdf.worker.min.mjs");
