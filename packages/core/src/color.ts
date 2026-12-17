import type { ColorInput, RGBA } from './types.js';

const NAMED: Record<string, RGBA> = {
  transparent: [0, 0, 0, 0],
  black: [0, 0, 0, 1],
  white: [1, 1, 1, 1],
  red: [1, 0, 0, 1],
  green: [0, 128 / 255, 0, 1],
  blue: [0, 0, 1, 1],
  yellow: [1, 1, 0, 1],
  cyan: [0, 1, 1, 1],
  magenta: [1, 0, 1, 1],
  gray: [128 / 255, 128 / 255, 128 / 255, 1],
  grey: [128 / 255, 128 / 255, 128 / 255, 1],
  orange: [1, 165 / 255, 0, 1],
  purple: [128 / 255, 0, 128 / 255, 1]
};

function hexToRgba(hex: string): RGBA {
  let h = hex.slice(1);
  if (h.length === 3 || h.length === 4) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (h.length !== 6 && h.length !== 8) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 1];
}

export function parseColor(input: ColorInput | null | undefined): RGBA {
  if (input == null) return [0, 0, 0, 0];
  if (Array.isArray(input)) {
    return [input[0] ?? 0, input[1] ?? 0, input[2] ?? 0, input[3] ?? 1];
  }
  const s = input.trim().toLowerCase();
  if (s in NAMED) return [...NAMED[s]] as RGBA;
  if (s.startsWith('#')) return hexToRgba(s);
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(',').map((p) => p.trim());
    if (parts.length === 3 || parts.length === 4) {
      const channel = (v: string) =>
        v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v) / 255;
      return [
        channel(parts[0]),
        channel(parts[1]),
        channel(parts[2]),
        parts.length === 4 ? parseFloat(parts[3]) : 1
      ];
    }
  }
  throw new Error(`Invalid color: ${input}`);
}
