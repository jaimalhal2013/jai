import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  StandardFonts,
  decodePDFRawStream,
} from "pdf-lib";

export type PdfNativeFragment = {
  str: string;
  transform: number[];
  width?: number;
  height?: number;
  fontName?: string;
  fontFamily?: string;
};

export type PdfNativeSelection = PdfNativeFragment & {
  fragments?: PdfNativeFragment[];
  size?: number;
};

export type PdfNativeEditOptions = {
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  fontFamily?: string;
  x?: number;
  y?: number;
  align?: "left" | "center" | "right";
};

export type PdfNativeStyle = {
  supported: boolean;
  reason?: string;
  fontFamily: string;
  baseFont: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
};

export type PdfNativeEditResult =
  | { ok: true; fontFamily: string; fontSize: number; horizontalScale: number; fragmentsReplaced: number }
  | { ok: false; reason: string };

type Matrix = [number, number, number, number, number, number];
type ParsedString = { start: number; end: number; decoded: string };
type TextCandidate = {
  streamRef: PDFRef;
  streamText: string;
  blockStart: number;
  blockEnd: number;
  block: string;
  tokenStart: number;
  tokenEnd: number;
  operatorEnd: number;
  fontStart: number;
  fontEnd: number;
  fontResource: string;
  fontSize: number;
  baseFont: string;
  matrixStart: number;
  matrixEnd: number;
  ctm: Matrix;
  textMatrix: Matrix;
  x: number;
  y: number;
};

const identity: Matrix = [1, 0, 0, 1, 0, 0];
const fontCommand = /\/([A-Za-z0-9_.+-]+)\s+([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+Tf\b/g;
const matrixCommand = /([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+(cm|Tm)\b/g;

const winAnsiSpecial: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84,
  0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

function bytesToBinaryString(bytes: Uint8Array): string {
  let result = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    result += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  }
  return result;
}

function binaryStringToBytes(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i++) bytes[i] = value.charCodeAt(i) & 0xff;
  return bytes;
}

function decodeWinAnsi(bytes: number[]): string {
  return new TextDecoder("windows-1252").decode(new Uint8Array(bytes));
}

function parseLiteralString(source: string, start: number): ParsedString | null {
  if (source[start] !== "(") return null;
  let depth = 1;
  const bytes: number[] = [];
  for (let i = start + 1; i < source.length; i++) {
    const char = source[i];
    const code = source.charCodeAt(i);
    if (char === "\\") {
      if (i + 1 >= source.length) return null;
      const next = source[++i];
      if (next === "n") bytes.push(10);
      else if (next === "r") bytes.push(13);
      else if (next === "t") bytes.push(9);
      else if (next === "b") bytes.push(8);
      else if (next === "f") bytes.push(12);
      else if (next === "\r") {
        if (source[i + 1] === "\n") i++;
      } else if (next === "\n") {
        // PDF line continuation.
      } else if (/[0-7]/.test(next)) {
        let octal = next;
        for (let n = 0; n < 2 && /[0-7]/.test(source[i + 1] || ""); n++) octal += source[++i];
        bytes.push(parseInt(octal, 8) & 0xff);
      } else {
        bytes.push(next.charCodeAt(0) & 0xff);
      }
      continue;
    }
    if (char === "(") {
      depth++;
      bytes.push(code & 0xff);
    } else if (char === ")") {
      depth--;
      if (depth === 0) return { start, end: i + 1, decoded: decodeWinAnsi(bytes) };
      bytes.push(code & 0xff);
    } else {
      bytes.push(code & 0xff);
    }
  }
  return null;
}

function parseHexString(source: string, start: number): ParsedString | null {
  if (source[start] !== "<" || source[start + 1] === "<") return null;
  const end = source.indexOf(">", start + 1);
  if (end < 0) return null;
  const hex = source.slice(start + 1, end).replace(/\s+/g, "");
  if (!/^[0-9a-f]*$/i.test(hex)) return null;
  const padded = hex.length % 2 ? hex + "0" : hex;
  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 2) bytes.push(parseInt(padded.slice(i, i + 2), 16));
  // This editor deliberately refuses UTF-16 strings; their font encoding needs a separate mapper.
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { start, end: end + 1, decoded: "" };
  return { start, end: end + 1, decoded: decodeWinAnsi(bytes) };
}

function skipSpaceAndComments(source: string, index: number): number {
  let i = index;
  while (i < source.length) {
    if (/\s/.test(source[i])) {
      i++;
      continue;
    }
    if (source[i] === "%") {
      while (i < source.length && source[i] !== "\n" && source[i] !== "\r") i++;
      continue;
    }
    break;
  }
  return i;
}

function multiplyMatrix(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function getBlockMatrix(block: string, beforeIndex: number): { ctm: Matrix; textMatrix: Matrix; start: number; end: number; x: number; y: number } | null {
  let ctm: Matrix = [...identity];
  let textMatrix: Matrix = [...identity];
  let lastTextMatrix: RegExpExecArray | null = null;
  matrixCommand.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = matrixCommand.exec(block)) !== null && match.index < beforeIndex) {
    const matrix: Matrix = [
      Number(match[1]), Number(match[2]), Number(match[3]),
      Number(match[4]), Number(match[5]), Number(match[6]),
    ];
    if (match[7] === "cm") {
      ctm = multiplyMatrix(ctm, matrix);
    } else {
      textMatrix = matrix;
      lastTextMatrix = match;
    }
  }
  if (!lastTextMatrix) return null;
  const combined = multiplyMatrix(ctm, textMatrix);
  return {
    ctm,
    textMatrix,
    start: lastTextMatrix.index,
    end: lastTextMatrix.index + lastTextMatrix[0].length,
    x: combined[4],
    y: combined[5],
  };
}

function encodeWinAnsiLiteral(value: string): string | null {
  let literal = "(";
  for (let characterIndex = 0; characterIndex < value.length; characterIndex++) {
    const character = value[characterIndex];
    const code = character.codePointAt(0)!;
    const byte = code <= 0x7f || (code >= 0xa0 && code <= 0xff)
      ? code
      : winAnsiSpecial[code];
    if (byte === undefined) return null;
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      literal += "\\" + String.fromCharCode(byte);
    } else if (byte < 0x20 || byte > 0x7e) {
      literal += "\\" + byte.toString(8).padStart(3, "0");
    } else {
      literal += String.fromCharCode(byte);
    }
  }
  return literal + ")";
}

function getPageFontResources(document: PDFDocument, page: any): PDFDict | null {
  try {
    const resources = page.node.normalizedEntries().Resources as PDFDict;
    const rawFonts = resources.get(PDFName.of("Font"));
    if (!rawFonts) return null;
    return document.context.lookup(rawFonts, PDFDict);
  } catch {
    return null;
  }
}

function getFontInfo(document: PDFDocument, page: any, resourceName: string): { baseFont: string; subtype: string; encoding: string } | null {
  try {
    const fonts = getPageFontResources(document, page);
    if (!fonts) return null;
    const raw = fonts.get(PDFName.of(resourceName));
    if (!raw) return null;
    const dict = document.context.lookup(raw, PDFDict);
    return {
      baseFont: dict.get(PDFName.of("BaseFont"))?.toString().replace(/^\//, "") || "",
      subtype: dict.get(PDFName.of("Subtype"))?.toString().replace(/^\//, "") || "",
      encoding: dict.get(PDFName.of("Encoding"))?.toString().replace(/^\//, "") || "",
    };
  } catch {
    return null;
  }
}

function parseTextArray(source: string, start: number): ParsedString | null {
  if (source[start] !== "[") return null;
  let index = start + 1;
  let decoded = "";
  while (index < source.length) {
    index = skipSpaceAndComments(source, index);
    if (source[index] === "]") return { start, end: index + 1, decoded };
    if (source[index] === "(" || source[index] === "<") {
      const token = source[index] === "("
        ? parseLiteralString(source, index)
        : parseHexString(source, index);
      if (!token) return null;
      decoded += token.decoded;
      index = token.end;
      continue;
    }
    // TJ arrays may interleave numeric kerning adjustments with strings.
    // Keep scanning past numbers, but reject nested/unknown objects.
    const numberMatch = /^[-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)/.exec(source.slice(index));
    if (!numberMatch) return null;
    index += numberMatch[0].length;
  }
  return null;
}

function findTextToken(block: string, target: string): { token: ParsedString; operatorEnd: number; count: number } | null {
  let found: { token: ParsedString; operatorEnd: number } | null = null;
  let count = 0;
  for (let i = 0; i < block.length; i++) {
    if (block[i] !== "(" && block[i] !== "<" && block[i] !== "[") continue;
    const token = block[i] === "("
      ? parseLiteralString(block, i)
      : block[i] === "<"
        ? parseHexString(block, i)
        : parseTextArray(block, i);
    if (!token) continue;
    const operatorStart = skipSpaceAndComments(block, token.end);
    const operator = block.slice(operatorStart, operatorStart + 2);
    if (operator === "Tj" || operator === "TJ") {
      count++;
      if (token.decoded === target) found = { token, operatorEnd: operatorStart + 2 };
    }
    i = token.end - 1;
  }
  return found ? { ...found, count } : null;
}

export function canLocatePdfTextShowOperand(block: string, target: string): boolean {
  const match = findTextToken(block, target);
  return Boolean(match && match.count === 1 && match.token.decoded === target);
}

function findCandidateInStream(
  document: PDFDocument,
  page: any,
  streamRef: PDFRef,
  streamText: string,
  fragment: PdfNativeFragment,
): TextCandidate | null {
  const target = String(fragment.str || "");
  const targetX = Number(fragment.transform?.[4]);
  const targetY = Number(fragment.transform?.[5]);
  if (!target || !Number.isFinite(targetX) || !Number.isFinite(targetY)) return null;

  const blockPattern = /\bBT\b([\s\S]*?)\bET\b/g;
  let blockMatch: RegExpExecArray | null;
  let best: TextCandidate | null = null;
  let bestDistance = Infinity;
  while ((blockMatch = blockPattern.exec(streamText)) !== null) {
    const block = blockMatch[1];
    const blockStart = blockMatch.index + blockMatch[0].indexOf(block);
    const shown = findTextToken(block, target);
    if (!shown || shown.count !== 1) continue;
    const fontMatches = Array.from(block.matchAll(fontCommand)).filter(match => match.index !== undefined && match.index < shown.token.start);
    const fontMatch = fontMatches[fontMatches.length - 1];
    if (!fontMatch || fontMatch.index === undefined) continue;
    const matrix = getBlockMatrix(block, shown.token.start);
    if (!matrix) continue;
    const distance = Math.hypot(matrix.x - targetX, matrix.y - targetY);
    if (distance > 3 || distance >= bestDistance) continue;
    const resourceName = fontMatch[1];
    const info = getFontInfo(document, page, resourceName);
    if (!info || info.subtype !== "Type1" || !/^WinAnsiEncoding$/i.test(info.encoding || "WinAnsiEncoding")) continue;
    if (!/^(Helvetica|Helvetica-Bold|Helvetica-Oblique|Helvetica-BoldOblique|Times-Roman|Times-Bold|Times-Italic|Times-BoldItalic|Courier|Courier-Bold|Courier-Oblique|Courier-BoldOblique)$/i.test(info.baseFont)) continue;

    bestDistance = distance;
    best = {
      streamRef,
      streamText,
      blockStart,
      blockEnd: blockStart + block.length,
      block,
      tokenStart: shown.token.start,
      tokenEnd: shown.token.end,
      operatorEnd: shown.operatorEnd,
      fontStart: fontMatch.index,
      fontEnd: fontMatch.index + fontMatch[0].length,
      fontResource: resourceName,
      fontSize: Number(fontMatch[2]),
      baseFont: info.baseFont,
      matrixStart: matrix.start,
      matrixEnd: matrix.end,
      ctm: matrix.ctm,
      textMatrix: matrix.textMatrix,
      x: matrix.x,
      y: matrix.y,
    };
  }
  return best;
}

function standardFontKey(baseFont: string, bold: boolean, italic: boolean): string | null {
  const base = baseFont.startsWith("Helvetica") ? "Helvetica"
    : baseFont.startsWith("Times") ? "TimesRoman"
    : baseFont.startsWith("Courier") ? "Courier"
    : null;
  if (!base) return null;
  if (base === "TimesRoman") {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (bold && italic) return base === "Helvetica" ? StandardFonts.HelveticaBoldOblique : StandardFonts.CourierBoldOblique;
  if (bold) return base === "Helvetica" ? StandardFonts.HelveticaBold : StandardFonts.CourierBold;
  if (italic) return base === "Helvetica" ? StandardFonts.HelveticaOblique : StandardFonts.CourierOblique;
  return base === "Helvetica" ? StandardFonts.Helvetica : StandardFonts.Courier;
}

function variantBaseFont(baseFont: string, bold: boolean, italic: boolean): string | null {
  const base = baseFont.startsWith("Helvetica") ? "Helvetica"
    : baseFont.startsWith("Times") ? "Times"
    : baseFont.startsWith("Courier") ? "Courier"
    : null;
  if (!base) return null;
  if (base === "Times") {
    if (bold && italic) return "Times-BoldItalic";
    if (bold) return "Times-Bold";
    if (italic) return "Times-Italic";
    return "Times-Roman";
  }
  if (base === "Courier") {
    if (bold && italic) return "Courier-BoldOblique";
    if (bold) return "Courier-Bold";
    if (italic) return "Courier-Oblique";
    return "Courier";
  }
  if (bold && italic) return "Helvetica-BoldOblique";
  if (bold) return "Helvetica-Bold";
  if (italic) return "Helvetica-Oblique";
  return "Helvetica";
}

function readVariant(baseFont: string): { bold: boolean; italic: boolean; family: string } {
  return {
    bold: /Bold/i.test(baseFont),
    italic: /Oblique|Italic/i.test(baseFont),
    family: baseFont.startsWith("Times") ? "times-roman" : baseFont.startsWith("Courier") ? "courier" : "helvetica",
  };
}

function parseHexColor(value: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  return [
    parseInt(match[1].slice(0, 2), 16) / 255,
    parseInt(match[1].slice(2, 4), 16) / 255,
    parseInt(match[1].slice(4, 6), 16) / 255,
  ];
}

function numberString(value: number): string {
  return (Math.round(value * 10000) / 10000).toString();
}

function getPriorHorizontalScale(block: string, beforeIndex: number): number {
  const matches = Array.from(block.slice(0, beforeIndex).matchAll(/([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+Tz\b/g));
  return matches.length ? Number(matches[matches.length - 1][1]) : 100;
}

function invertTransform(matrix: Matrix, x: number, y: number): [number, number] | null {
  const determinant = matrix[0] * matrix[3] - matrix[1] * matrix[2];
  if (Math.abs(determinant) < 1e-8) return null;
  const tx = x - matrix[4], ty = y - matrix[5];
  return [
    (matrix[3] * tx - matrix[2] * ty) / determinant,
    (-matrix[1] * tx + matrix[0] * ty) / determinant,
  ];
}

function getFragments(selection: PdfNativeSelection): PdfNativeFragment[] {
  if (selection.fragments?.length) return selection.fragments;
  return [{
    str: selection.str,
    transform: selection.transform,
    width: selection.width,
    height: selection.height,
    fontName: selection.fontName,
    fontFamily: selection.fontFamily,
  }];
}

function collectCandidates(
  document: PDFDocument,
  page: any,
  selection: PdfNativeSelection,
): TextCandidate[] {
  const rawContents = page.node.normalizedEntries().Contents as unknown;
  if (!rawContents) return [];
  const entries = rawContents instanceof PDFArray ? rawContents.asArray() : [rawContents];
  const streams: Array<{ ref: PDFRef; text: string }> = [];
  for (const entry of entries) {
    if (!(entry instanceof PDFRef)) continue;
    try {
      const stream = document.context.lookup(entry) as PDFRawStream;
      const text = bytesToBinaryString(decodePDFRawStream(stream).decode());
      streams.push({ ref: entry, text });
    } catch {
      // Filter types that pdf-lib cannot safely decode are left untouched.
    }
  }
  const result: TextCandidate[] = [];
  for (const fragment of getFragments(selection)) {
    let best: TextCandidate | null = null;
    for (const stream of streams) {
      const candidate = findCandidateInStream(document, page, stream.ref, stream.text, fragment);
      if (candidate && (!best || Math.hypot(candidate.x - Number(fragment.transform[4]), candidate.y - Number(fragment.transform[5])) <
        Math.hypot(best.x - Number(fragment.transform[4]), best.y - Number(fragment.transform[5])))) best = candidate;
    }
    if (!best) return [];
    result.push(best);
  }
  return result;
}

function getFontResources(document: PDFDocument, page: any): PDFDict | null {
  try {
    const resources = page.node.normalizedEntries().Resources as PDFDict;
    const raw = resources.get(PDFName.of("Font"));
    if (raw) return document.context.lookup(raw, PDFDict);
    const created = PDFDict.withContext(document.context);
    resources.set(PDFName.of("Font"), created);
    return created;
  } catch {
    return null;
  }
}

async function ensureFontResource(document: PDFDocument, page: any, desiredBaseFont: string): Promise<string | null> {
  const fonts = getFontResources(document, page);
  if (!fonts) return null;
  for (const key of fonts.keys()) {
    const raw = fonts.get(key);
    if (!raw) continue;
    try {
      const dict = document.context.lookup(raw, PDFDict);
      const baseFont = dict.get(PDFName.of("BaseFont"))?.toString().replace(/^\//, "");
      if (baseFont === desiredBaseFont) return key.toString().replace(/^\//, "");
    } catch {
      // Ignore a malformed font resource and keep searching.
    }
  }
  const family = desiredBaseFont.startsWith("Helvetica") ? "Helvetica"
    : desiredBaseFont.startsWith("Times") ? "Times"
    : desiredBaseFont.startsWith("Courier") ? "Courier"
    : null;
  if (!family) return null;
  const bold = /Bold/i.test(desiredBaseFont);
  const italic = /Oblique|Italic/i.test(desiredBaseFont);
  const standardFont = standardFontKey(desiredBaseFont, bold, italic);
  if (!standardFont) return null;
  const embedded = await document.embedFont(standardFont as any);
  await embedded.embed();
  let index = 1;
  let resourceName = "PDFlyFont" + index;
  while (fonts.get(PDFName.of(resourceName))) {
    index++;
    resourceName = "PDFlyFont" + index;
  }
  fonts.set(PDFName.of(resourceName), embedded.ref);
  return resourceName;
}

function patchTextBlock(
  candidate: TextCandidate,
  replacementLiteral: string,
  first: boolean,
  fontResource: string,
  fontSize: number,
  horizontalScale: number,
  position: [number, number] | null,
  color: [number, number, number] | null,
): { start: number; end: number; block: string } {
  const edits: Array<{ start: number; end: number; value: string }> = [];
  const priorScale = getPriorHorizontalScale(candidate.block, candidate.tokenStart);
  const textOperator = first
    ? (horizontalScale < 99.95
      ? numberString(horizontalScale) + " Tz " + replacementLiteral + " Tj " + numberString(priorScale) + " Tz"
      : replacementLiteral + " Tj")
    : "() Tj";
  edits.push({ start: candidate.tokenStart, end: candidate.operatorEnd, value: textOperator });
  const fontValue = "/" + fontResource + " " + numberString(fontSize) + " Tf";
  edits.push({ start: candidate.fontStart, end: candidate.fontEnd, value: fontValue });

  if (first && position) {
    const local = invertTransform(candidate.ctm, position[0], position[1]);
    if (!local) throw new Error("The selected PDF text is inside a non-invertible transform.");
    const matrix: Matrix = [...candidate.textMatrix];
    matrix[4] = local[0];
    matrix[5] = local[1];
    const matrixValue = matrix.map(numberString).join(" ") + " Tm";
    edits.push({ start: candidate.matrixStart, end: candidate.matrixEnd, value: matrixValue });
  }

  let block = candidate.block;
  edits.sort((a, b) => b.start - a.start);
  for (const edit of edits) block = block.slice(0, edit.start) + edit.value + block.slice(edit.end);
  if (first && color) {
    const colorOperator = color.map(numberString).join(" ") + " rg\n";
    block = "q\n" + colorOperator + block + "\nQ";
  }
  return { start: candidate.blockStart, end: candidate.blockEnd, block };
}

export async function inspectNativePdfTextStyle(
  document: PDFDocument,
  pageIndex: number,
  selection: PdfNativeSelection,
): Promise<PdfNativeStyle> {
  const page = document.getPage(pageIndex);
  const candidates = collectCandidates(document, page, selection);
  if (!candidates.length) {
    return { supported: false, reason: "This text run is not stored as a directly editable WinAnsi Type 1 text operator.", fontFamily: "unknown", baseFont: "", fontSize: 0, bold: false, italic: false };
  }
  const first = candidates[0];
  const variant = readVariant(first.baseFont);
  return { supported: true, fontFamily: variant.family, baseFont: first.baseFont, fontSize: first.fontSize, bold: variant.bold, italic: variant.italic };
}

export async function replaceNativePdfText(
  document: PDFDocument,
  pageIndex: number,
  selection: PdfNativeSelection,
  replacement: string,
  options: PdfNativeEditOptions = {},
): Promise<PdfNativeEditResult> {
  if (!selection?.str || !selection.transform) return { ok: false, reason: "Select one existing text line first." };
  if (!replacement.trim()) return { ok: false, reason: "Enter the replacement text first." };
  const replacementLiteral = encodeWinAnsiLiteral(replacement);
  if (!replacementLiteral) {
    return { ok: false, reason: "This PDF font uses WinAnsi characters. Use Latin characters for direct editing; other scripts need a visual text layer." };
  }
  const page = document.getPage(pageIndex);
  const candidates = collectCandidates(document, page, selection);
  if (!candidates.length) {
    return { ok: false, reason: "PDFly could not safely map every selected text fragment to an editable text operator. No original text was changed." };
  }
  const distinctTextBlocks = new Set(candidates.map(candidate =>
    candidate.streamRef.toString() + ":" + candidate.blockStart + ":" + candidate.blockEnd
  ));
  if (distinctTextBlocks.size !== candidates.length) {
    return {
      ok: false,
      reason: "This line is encoded using multiple text-show operators inside one PDF text block. PDFly has not changed it because editing that run safely requires preserving its character-spacing operators.",
    };
  }
  const first = candidates[0];
  if (candidates.some(candidate =>
    candidate.baseFont !== first.baseFont ||
    Math.abs(candidate.fontSize - first.fontSize) > 0.2 ||
    Math.abs(candidate.y - first.y) > Math.max(1, first.fontSize * 0.15)
  )) {
    return { ok: false, reason: "The selected line mixes fonts or baselines. Use the visual replacement tool for this mixed-style line." };
  }

  const originalVariant = readVariant(first.baseFont);
  const bold = options.bold ?? originalVariant.bold;
  const italic = options.italic ?? originalVariant.italic;
  let desiredBase = variantBaseFont(first.baseFont, bold, italic);
  if (options.fontFamily) {
    const requested = options.fontFamily.toLowerCase();
    const family = requested.includes("times") ? "Times"
      : requested.includes("courier") || requested.includes("mono") ? "Courier"
      : requested.includes("helvetica") || requested.includes("sans") ? "Helvetica"
      : null;
    if (!family) return { ok: false, reason: "Native editing currently supports Helvetica, Times and Courier families. Use visual replacement for this PDF font choice." };
    desiredBase = family === "Times"
      ? (bold && italic ? "Times-BoldItalic" : bold ? "Times-Bold" : italic ? "Times-Italic" : "Times-Roman")
      : family === "Courier"
        ? (bold && italic ? "Courier-BoldOblique" : bold ? "Courier-Bold" : italic ? "Courier-Oblique" : "Courier")
        : (bold && italic ? "Helvetica-BoldOblique" : bold ? "Helvetica-Bold" : italic ? "Helvetica-Oblique" : "Helvetica");
  }
  if (!desiredBase) return { ok: false, reason: "PDFly could not identify a compatible standard font variant for this text." };
  const fontResource = await ensureFontResource(document, page, desiredBase);
  const standardFont = standardFontKey(desiredBase, bold, italic);
  if (!fontResource || !standardFont) return { ok: false, reason: "The requested font variant could not be added safely to this PDF page." };
  const metricFont = await document.embedFont(standardFont as any);
  const targetSize = Math.max(4, Math.min(144, Number(options.fontSize) || first.fontSize));
  const sourceWidth = Math.max(1, Number(selection.width) || getFragments(selection).reduce((sum, fragment) => sum + Math.max(0, Number(fragment.width) || 0), 0));
  const replacementWidth = metricFont.widthOfTextAtSize(replacement, targetSize);
  const horizontalScale = replacementWidth > sourceWidth ? Math.max(45, Math.min(100, sourceWidth / replacementWidth * 100)) : 100;
  if (replacementWidth > sourceWidth && horizontalScale <= 45) {
    return { ok: false, reason: "The replacement is too wide to fit the selected text line without excessive compression. Shorten it or use a new text box." };
  }

  const color = options.color ? parseHexColor(options.color) : null;
  if (options.color && !color) return { ok: false, reason: "Choose a valid text color." };
  let movePosition = Number.isFinite(options.x) && Number.isFinite(options.y)
    ? [Number(options.x), Number(options.y)] as [number, number]
    : null;
  if (movePosition && options.align && options.align !== "left") {
    const renderedWidth = Math.min(sourceWidth, replacementWidth * horizontalScale / 100);
    const remaining = Math.max(0, sourceWidth - renderedWidth);
    movePosition = [
      movePosition[0] + (options.align === "center" ? remaining / 2 : remaining),
      movePosition[1],
    ];
  }

  const streamEdits = new Map<string, { ref: PDFRef; original: string; blocks: Array<{ start: number; end: number; block: string }> }>();
  candidates.forEach((candidate, index) => {
    const key = candidate.streamRef.toString();
    let group = streamEdits.get(key);
    if (!group) {
      group = { ref: candidate.streamRef, original: candidate.streamText, blocks: [] };
      streamEdits.set(key, group);
    }
    group.blocks.push(patchTextBlock(candidate, replacementLiteral, index === 0, fontResource, targetSize, horizontalScale, movePosition, color));
  });

  for (const group of Array.from(streamEdits.values())) {
    let updated = group.original;
    group.blocks.sort((a, b) => b.start - a.start);
    for (const edit of group.blocks) {
      updated = updated.slice(0, edit.start) + edit.block + updated.slice(edit.end);
    }
    document.context.assign(group.ref, document.context.flateStream(binaryStringToBytes(updated)));
  }

  return {
    ok: true,
    fontFamily: desiredBase,
    fontSize: targetSize,
    horizontalScale,
    fragmentsReplaced: candidates.length,
  };
}
