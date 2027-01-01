export type TextReplacementResult = {
  text: string;
  matches: number;
};

export function replaceTextOccurrences(
  text: string,
  search: string,
  replacement: string,
  caseSensitive = false,
): TextReplacementResult {
  if (!search) throw new Error("Enter text to find.");
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const expression = new RegExp(escaped, caseSensitive ? "g" : "gi");
  let matches = 0;
  const result = text.replace(expression, () => {
    matches += 1;
    return replacement;
  });
  return { text: result, matches };
}
