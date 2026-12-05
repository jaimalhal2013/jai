import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const workerSource = resolve("node_modules/pdfjs-dist/build/pdf.worker.min.mjs");
const workerDestination = resolve("public/pdf.worker.min.mjs");
if (!existsSync(workerSource)) {
  throw new Error("PDF.js worker not found. Run npm install before starting or building the app.");
}
mkdirSync(dirname(workerDestination), { recursive: true });
copyFileSync(workerSource, workerDestination);
console.log("Copied PDF.js worker to public/pdf.worker.min.mjs");

const fontDirectory = resolve("public/fonts");
mkdirSync(fontDirectory, { recursive: true });
const fonts = [
  ["NotoSansDevanagari.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/notosansdevanagari/NotoSansDevanagari%5Bwdth%2Cwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/notosansdevanagari/OFL.txt", "OFL-NotoSansDevanagari.txt"],
  ["NotoSerifDevanagari.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifdevanagari/NotoSerifDevanagari%5Bwdth%2Cwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifdevanagari/OFL.txt", "OFL-NotoSerifDevanagari.txt"],
  ["Hind-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/hind/Hind-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/hind/OFL.txt", "OFL-Hind.txt"],
  ["Mukta-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/mukta/Mukta-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/mukta/OFL.txt", "OFL-Mukta.txt"],
  ["TiroDevanagariHindi-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/tirodevanagarihindi/TiroDevanagariHindi-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/tirodevanagarihindi/OFL.txt", "OFL-TiroDevanagariHindi.txt"],
  ["Baloo2.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/baloo2/Baloo2%5Bwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/baloo2/OFL.txt", "OFL-Baloo2.txt"],
  ["Roboto.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/roboto/Roboto%5Bwdth%2Cwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/roboto/OFL.txt", "OFL-Roboto.txt"],
  ["Montserrat.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/OFL.txt", "OFL-Montserrat.txt"],
  ["Lato-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/lato/Lato-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/lato/OFL.txt", "OFL-Lato.txt"]
];
async function downloadAsset(fileName, url) {
  const destination = resolve(fontDirectory, fileName);
  if (existsSync(destination) && statSync(destination).size > 0) return;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download font asset ${fileName}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new Error(`Font asset ${fileName} was empty.`);
  writeFileSync(destination, bytes);
  console.log(`Downloaded ${fileName} (${Math.round(bytes.length / 1024)} KB)`);
}
await Promise.all(fonts.flatMap(([fontName, fontUrl, licenseUrl, licenseName]) => [
  downloadAsset(fontName, fontUrl),
  downloadAsset(licenseName, licenseUrl)
]));
