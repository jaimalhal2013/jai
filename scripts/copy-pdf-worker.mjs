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
  ["Lato-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/lato/Lato-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/lato/OFL.txt", "OFL-Lato.txt"],
  ["AnekDevanagari.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/anekdevanagari/AnekDevanagari%5Bwdth%2Cwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/anekdevanagari/OFL.txt", "OFL-AnekDevanagari.txt"],
  ["Akshar.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/akshar/Akshar%5BCTRS%2Cwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/akshar/OFL.txt", "OFL-Akshar.txt"],
  ["Khand-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/khand/Khand-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/khand/OFL.txt", "OFL-Khand.txt"],
  ["Martel-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/martel/Martel-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/martel/OFL.txt", "OFL-Martel.txt"],
  ["MartelSans-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/martelsans/MartelSans-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/martelsans/OFL.txt", "OFL-MartelSans.txt"],
  ["Sarpanch-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sarpanch/Sarpanch-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sarpanch/OFL.txt", "OFL-Sarpanch.txt"],
  ["Sarala-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sarala/Sarala-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sarala/OFL.txt", "OFL-Sarala.txt"],
  ["Sahitya-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sahitya/Sahitya-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sahitya/OFL.txt", "OFL-Sahitya.txt"],
  ["Sumana-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sumana/Sumana-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/sumana/OFL.txt", "OFL-Sumana.txt"],
  ["RozhaOne-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/rozhaone/RozhaOne-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/rozhaone/OFL.txt", "OFL-RozhaOne.txt"],
  ["YatraOne-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/yatraone/YatraOne-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/yatraone/OFL.txt", "OFL-YatraOne.txt"],
  ["Biryani-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/biryani/Biryani-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/biryani/OFL.txt", "OFL-Biryani.txt"],
  ["Gotu-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/gotu/Gotu-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/gotu/OFL.txt", "OFL-Gotu.txt"],
  ["Kalam-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/kalam/Kalam-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/kalam/OFL.txt", "OFL-Kalam.txt"],
  ["Eczar.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/eczar/Eczar%5Bwght%5D.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/eczar/OFL.txt", "OFL-Eczar.txt"],
  ["Arya-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/arya/Arya-Regular.ttf", "https://raw.githubusercontent.com/google/fonts/main/ofl/arya/OFL.txt", "OFL-Arya.txt"]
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
