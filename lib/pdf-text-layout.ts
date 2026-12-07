export type PdfTextLine = {
  id: string;
  str: string;
  transform: number[];
  width: number;
  height: number;
  size: number;
  x0: number;
  x1: number;
  baseline: number;
  fontName: string;
  fontFamily: string;
  fragments: Array<{str:string;transform:number[];width:number;height:number;fontName:string;fontFamily:string}>;
};

type TextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
};

type TextStyles = Record<string, { fontFamily?: string }>;

export function groupPdfTextLines(
  items: TextItem[],
  styles: TextStyles,
  viewport: { convertToViewportPoint: (x: number, y: number) => number[] },
): PdfTextLine[] {
  const lines: PdfTextLine[] = [];
  for (const item of items) {
    if (!item.str?.trim() || !item.transform || item.transform.length < 6) continue;
    const [a, b, c, d, e, f] = item.transform;
    const advance = Math.hypot(a, b);
    const size = Math.max(1, Math.hypot(c, d));
    if (!advance) continue;
    const [x0, y] = viewport.convertToViewportPoint(e, f);
    const [x1, y1] = viewport.convertToViewportPoint(e + (a / advance) * (Number(item.width) || 0), f + (b / advance) * (Number(item.width) || 0));
    if (Math.abs(y1 - y) > 1 || x1 < x0) continue;
    const fontName = String(item.fontName || "");
    const family = styles[fontName]?.fontFamily || fontName || "sans-serif";
    const previous = lines[lines.length - 1];
    const canJoin = previous &&
      Math.abs(previous.baseline - y) < Math.min(previous.size, size) * 0.2 &&
      Math.abs(previous.size - size) < 1 &&
      previous.fontName === fontName &&
      x0 >= previous.x1 - 1 &&
      x0 - previous.x1 < size;
    if (canJoin) {
      const gap = x0 - previous.x1 > size * 0.15 && !/\s$/.test(previous.str) && !/^\s/.test(item.str);
      previous.str += (gap ? " " : "") + item.str;
      previous.x1 = Math.max(previous.x1, x1);
      previous.width = Math.max(0, previous.x1 - previous.x0);
      previous.fragments.push({str:item.str,transform:[...item.transform],width:Number(item.width)||0,height:Number(item.height)||size,fontName,fontFamily:family});
      continue;
    }
    lines.push({
      id: "line-" + lines.length,
      str: item.str,
      transform: [...item.transform],
      width: Math.max(0, x1 - x0),
      height: size,
      size,
      x0,
      x1,
      baseline: y,
      fontName,
      fontFamily: family,
      fragments: [{str:item.str,transform:[...item.transform],width:Number(item.width)||0,height:Number(item.height)||size,fontName,fontFamily:family}],
    });
  }
  return lines.filter(line => line.str.trim());
}
