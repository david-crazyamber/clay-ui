import type { TextMeasureResult, TextMeasurer, TextStyle } from './types.js';

export function defaultLineHeight(style: TextStyle): number {
  const fontSize = style.fontSize ?? 14;
  return fontSize * (style.lineHeight ?? 1.35);
}

export function wrapLines(
  text: string,
  maxWidth: number | undefined,
  measureWidth: (line: string) => number
): { lines: string[]; width: number; height: number } {
  const EPSILON = 0.01;
  const fits = (width: number) => maxWidth == null || width <= maxWidth + EPSILON;
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  let maxLine = 0;
  for (const paragraph of paragraphs) {
    if (maxWidth == null || fits(measureWidth(paragraph))) {
      lines.push(paragraph);
      maxLine = Math.max(maxLine, measureWidth(paragraph));
      continue;
    }
    const words = paragraph.split(/(\s+)/).filter((w) => w.length > 0);
    let current = '';
    const pushLine = () => {
      lines.push(current);
      maxLine = Math.max(maxLine, measureWidth(current));
      current = '';
    };
    const addToken = (token: string) => {
      const candidate = current + token;
      if (current.length === 0 || fits(measureWidth(candidate))) {
        if (current.length === 0 && !fits(measureWidth(token))) {
          let piece = '';
          for (const ch of token) {
            if (piece.length > 0 && !fits(measureWidth(piece + ch))) {
              current = piece;
              pushLine();
              piece = ch;
            } else {
              piece += ch;
            }
          }
          current = piece;
          return;
        }
        current = candidate;
        return;
      }
      current = current.replace(/\s+$/, '');
      pushLine();
      if (/^\s+$/.test(token)) return;
      addToken(token);
    };
    for (const word of words) addToken(word);
    if (current.length > 0 || words.length === 0) pushLine();
  }
  return { lines, width: maxLine, height: lines.length };
}

export function createDefaultTextMeasurer(): TextMeasurer {
  return {
    measure(text: string, style: TextStyle, maxWidth?: number): TextMeasureResult {
      const fontSize = style.fontSize ?? 14;
      const charWidth = fontSize * 0.55;
      const lineHeight = defaultLineHeight(style);
      const wrapped = wrapLines(text, maxWidth, (s) => s.length * charWidth);
      return {
        width: wrapped.width,
        height: wrapped.height * lineHeight,
        lines: wrapped.lines
      };
    }
  };
}
