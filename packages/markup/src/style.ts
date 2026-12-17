type StyleValueType = 'dimension' | 'number' | 'edges' | 'color' | 'string' | 'fontWeight' | 'fontLevel' | 'enum';

export const FONT_SIZES: Record<number, number> = {
  1: 6,
  2: 12,
  3: 18,
  4: 24,
  5: 30,
  6: 36,
  7: 42,
  8: 48,
  9: 54,
  10: 60,
  11: 66,
  12: 72
};

interface StyleProperty {
  key: string;
  type: StyleValueType;
  values?: readonly string[];
}

export const STYLE_PROPERTIES: Record<string, StyleProperty> = {
  display: { key: 'display', type: 'enum', values: ['flex', 'block', 'grid', 'none'] },
  position: { key: 'position', type: 'enum', values: ['relative', 'absolute'] },
  'flex-direction': {
    key: 'flexDirection',
    type: 'enum',
    values: ['row', 'column', 'row-reverse', 'column-reverse']
  },
  'flex-wrap': { key: 'flexWrap', type: 'enum', values: ['nowrap', 'wrap', 'wrap-reverse'] },
  'justify-content': {
    key: 'justifyContent',
    type: 'enum',
    values: ['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly']
  },
  'align-items': {
    key: 'alignItems',
    type: 'enum',
    values: ['flex-start', 'flex-end', 'center', 'stretch']
  },
  'align-self': {
    key: 'alignSelf',
    type: 'enum',
    values: ['auto', 'flex-start', 'flex-end', 'center', 'stretch']
  },
  'align-content': {
    key: 'alignContent',
    type: 'enum',
    values: [
      'flex-start',
      'flex-end',
      'center',
      'stretch',
      'space-between',
      'space-around',
      'space-evenly'
    ]
  },
  'flex-grow': { key: 'flexGrow', type: 'number' },
  'flex-shrink': { key: 'flexShrink', type: 'number' },
  'flex-basis': { key: 'flexBasis', type: 'dimension' },
  width: { key: 'width', type: 'dimension' },
  height: { key: 'height', type: 'dimension' },
  'min-width': { key: 'minWidth', type: 'dimension' },
  'min-height': { key: 'minHeight', type: 'dimension' },
  'max-width': { key: 'maxWidth', type: 'dimension' },
  'max-height': { key: 'maxHeight', type: 'dimension' },
  padding: { key: 'padding', type: 'edges' },
  margin: { key: 'margin', type: 'edges' },
  gap: { key: 'gap', type: 'number' },
  'row-gap': { key: 'rowGap', type: 'number' },
  'column-gap': { key: 'columnGap', type: 'number' },
  top: { key: 'top', type: 'dimension' },
  right: { key: 'right', type: 'dimension' },
  bottom: { key: 'bottom', type: 'dimension' },
  left: { key: 'left', type: 'dimension' },
  'z-index': { key: 'zIndex', type: 'number' },
  overflow: { key: 'overflow', type: 'enum', values: ['visible', 'hidden'] },
  opacity: { key: 'opacity', type: 'number' },
  'background-color': { key: 'backgroundColor', type: 'color' },
  background: { key: 'backgroundColor', type: 'color' },
  color: { key: 'color', type: 'color' },
  'font-family': { key: 'fontFamily', type: 'string' },
  'font-size': { key: 'fontSize', type: 'number' },
  font: { key: 'fontSize', type: 'fontLevel' },
  'font-weight': { key: 'fontWeight', type: 'fontWeight' },
  'line-height': { key: 'lineHeight', type: 'number' },
  'text-align': { key: 'textAlign', type: 'enum', values: ['left', 'center', 'right'] },
  'vertical-align': { key: 'verticalAlign', type: 'enum', values: ['top', 'middle', 'bottom'] }
};

const ATTR_LOOKUP = new Map<string, StyleProperty>();
for (const [name, prop] of Object.entries(STYLE_PROPERTIES)) {
  ATTR_LOOKUP.set(name, prop);
  ATTR_LOOKUP.set(prop.key, prop);
}

function parseLengthNumber(value: string, label: string): number {
  const trimmed = value.trim();
  const cleaned = trimmed.endsWith('px') ? trimmed.slice(0, -2) : trimmed;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) throw new Error(`Invalid ${label} value "${value}"`);
  return n;
}

function parseEdges(value: string, label: string): number | number[] {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0 || parts.length > 4) {
    throw new Error(`Invalid ${label} value "${value}"`);
  }
  const nums = parts.map((p) => parseLengthNumber(p, label));
  if (nums.length === 1) return nums[0];
  if (nums.length === 2) return [nums[0], nums[1]];
  if (nums.length === 3) return [nums[0], nums[1], nums[2], nums[1]];
  return [nums[0], nums[1], nums[2], nums[3]];
}

function parseValue(prop: StyleProperty, raw: string): unknown {
  const value = raw.trim();
  if (value.length === 0) throw new Error(`Empty value for style property "${prop.key}"`);
  switch (prop.type) {
    case 'dimension': {
      if (value === 'auto') return 'auto';
      if (value.endsWith('%')) {
        const n = Number(value.slice(0, -1));
        if (!Number.isFinite(n)) throw new Error(`Invalid dimension "${value}"`);
        return `${n}%`;
      }
      return parseLengthNumber(value, prop.key);
    }
    case 'number':
      return parseLengthNumber(value, prop.key);
    case 'edges':
      return parseEdges(value, prop.key);
    case 'fontLevel': {
      const level = Number(value);
      if (!/^\d+$/.test(value) || level < 1 || level > 12) {
        throw new Error(`Invalid font level "${value}" (expected 1-12)`);
      }
      return FONT_SIZES[level];
    }
    case 'fontWeight': {
      if (value === 'normal' || value === 'bold') return value;
      const n = Number(value);
      if (!Number.isFinite(n)) throw new Error(`Invalid fontWeight "${value}"`);
      return n;
    }
    case 'enum': {
      if (prop.values && !prop.values.includes(value)) {
        throw new Error(
          `Invalid value "${value}" for "${prop.key}" (expected one of: ${prop.values.join(', ')})`
        );
      }
      return value;
    }
    case 'color':
    case 'string':
      return value;
  }
}

export function parseStyleProperty(target: Record<string, unknown>, name: string, raw: string): void {
  const prop = STYLE_PROPERTIES[name] ?? ATTR_LOOKUP.get(name);
  if (!prop) throw new Error(`Unknown style property "${name}"`);
  target[prop.key] = parseValue(prop, raw);
}

export function parseStyleText(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const declaration of text.split(';')) {
    const trimmed = declaration.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(':');
    if (colon < 0) throw new Error(`Invalid style declaration "${trimmed}"`);
    const name = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim();
    parseStyleProperty(out, name, value);
  }
  return out;
}

export function parseDirectStyleAttrs(attrs: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'style') continue;
    const prop = ATTR_LOOKUP.get(name);
    if (!prop) continue;
    if (prop.key === 'color' && name === 'color') {
      out.color = parseValue(prop, value);
    } else {
      out[prop.key] = parseValue(prop, value);
    }
  }
  return out;
}

export function parseBoolAttr(value: string, name: string): boolean {
  const v = value.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === 'yes') return true;
  if (v === 'false' || v === '0' || v === 'no') return false;
  throw new Error(`Invalid boolean for "${name}": "${value}"`);
}
