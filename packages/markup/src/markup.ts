import { parseXML, type XmlElement } from './xml.js';
import { parseBoolAttr, parseDirectStyleAttrs, parseStyleText } from './style.js';

export interface MarkupStateOverride {
  texture?: string;
}

export interface MarkupNode {
  id: string;
  role?: string;
  style?: Record<string, unknown>;
  texture?: string;
  nineSlice?: number | { top: number; right: number; bottom: number; left: number };
  text?: string;
  visible?: boolean;
  disabled?: boolean;
  selected?: boolean;
  pointerEvents?: 'auto' | 'none';
  states?: Record<string, MarkupStateOverride>;
  actions?: Record<string, string>;
  children?: MarkupNode[];
}

export interface ParsedMarkup {
  root: MarkupNode;
  textures: string[];
}

export interface LoadMarkupOptions {
  readText?: (location: string) => Promise<string>;
}

const EVENT_ATTRS: Record<string, string> = {
  'on-click': 'click',
  'on-tap': 'click',
  'on-pointer-down': 'pointerdown',
  'on-pointer-move': 'pointermove',
  'on-pointer-up': 'pointerup',
  'on-pointer-cancel': 'pointercancel',
  'on-pointer-enter': 'pointerenter',
  'on-pointer-leave': 'pointerleave'
};

const STATE_ATTRS: Record<string, string> = {
  'hover-src': 'hover',
  'pressed-src': 'pressed',
  'selected-src': 'selected',
  'disabled-src': 'disabled'
};

function collapseText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function parseNineSlice(value: string): number | { top: number; right: number; bottom: number; left: number } {
  const parts = value
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((part) => {
      const cleaned = part.endsWith('px') ? part.slice(0, -2) : part;
      const n = Number(cleaned);
      if (!Number.isFinite(n)) throw new Error(`Invalid nine-slice value "${value}"`);
      return n;
    });
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) {
    return { top: parts[0], right: parts[1], bottom: parts[0], left: parts[1] };
  }
  if (parts.length === 4) {
    return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[3] };
  }
  throw new Error(`Invalid nine-slice value "${value}" (expected 1, 2 or 4 numbers)`);
}

function mapElement(
  el: XmlElement,
  assetRefs: string[],
  seenIds: Set<string>,
  autoCounter: { next: number }
): MarkupNode {
  const attrs = el.attrs;
  let id = attrs.id;
  if (!id) {
    do {
      id = `__auto_${++autoCounter.next}`;
    } while (seenIds.has(id));
  }
  if (seenIds.has(id)) throw new Error(`Duplicate element id "${id}" at line ${el.line}`);
  seenIds.add(id);

  const style: Record<string, unknown> = {};
  if (attrs.style) Object.assign(style, parseStyleText(attrs.style));
  Object.assign(style, parseDirectStyleAttrs(attrs));

  const addAsset = (ref: string): string => {
    const trimmed = ref.trim();
    if (!assetRefs.includes(trimmed)) assetRefs.push(trimmed);
    return trimmed;
  };

  const node: MarkupNode = { id };
  if (attrs.role) node.role = attrs.role;
  if (Object.keys(style).length > 0) node.style = style;

  const baseSrc = attrs.src ?? attrs.texture;
  if (baseSrc && baseSrc.trim()) node.texture = addAsset(baseSrc);
  if (attrs['nine-slice'] !== undefined) node.nineSlice = parseNineSlice(attrs['nine-slice']);

  const states: Record<string, MarkupStateOverride> = {};
  for (const [attr, state] of Object.entries(STATE_ATTRS)) {
    const value = attrs[attr];
    if (value && value.trim()) {
      states[state] = { texture: addAsset(value) };
    }
  }
  if (Object.keys(states).length > 0) node.states = states;

  const actions: Record<string, string> = {};
  for (const [attr, eventName] of Object.entries(EVENT_ATTRS)) {
    const value = attrs[attr];
    if (value && value.trim()) actions[eventName] = value.trim();
  }
  if (Object.keys(actions).length > 0) node.actions = actions;

  const tag = el.tag.toLowerCase();
  if (attrs.text !== undefined) {
    node.text = attrs.text;
  } else if (tag === 'text') {
    node.text = collapseText(el.text);
  }

  if (attrs.visible !== undefined) node.visible = parseBoolAttr(attrs.visible, 'visible');
  if (attrs.disabled !== undefined) node.disabled = parseBoolAttr(attrs.disabled, 'disabled');
  if (attrs.selected !== undefined) node.selected = parseBoolAttr(attrs.selected, 'selected');

  if (attrs['pointer-events'] !== undefined) {
    const pe = attrs['pointer-events'].trim();
    if (pe !== 'auto' && pe !== 'none') {
      throw new Error(`Invalid pointer-events value "${pe}"`);
    }
    node.pointerEvents = pe;
  }

  if (el.children.length > 0) {
    node.children = el.children.map((child) => mapElement(child, assetRefs, seenIds, autoCounter));
  }

  return node;
}

export function parseMarkup(source: string): ParsedMarkup {
  const xml = parseXML(source);
  const textures: string[] = [];
  const root = mapElement(xml, textures, new Set<string>(), { next: 0 });
  return { root, textures };
}

async function defaultReadText(location: string): Promise<string> {
  const fetchFn = (globalThis as { fetch?: (input: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }> }).fetch;
  if (typeof fetchFn !== 'function') {
    throw new Error('No fetch implementation available to read the XML document; pass options.readText');
  }
  const response = await fetchFn(location);
  if (!response.ok) {
    throw new Error(`Failed to load XML document "${location}" (${response.status})`);
  }
  return response.text();
}

export async function loadMarkup(
  location: string,
  options: LoadMarkupOptions = {}
): Promise<ParsedMarkup> {
  const readText = options.readText ?? defaultReadText;
  const source = await readText(location);
  return parseMarkup(source);
}

export { parseXML };
