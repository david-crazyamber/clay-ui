import { parseColor } from './color.js';
import type { ColorInput, Style } from './types.js';
import { EASINGS, Tween, type EasingFunction, type EasingName } from './tween.js';

export type TweenDimension = number | `${number}%`;

export interface TweenStylePatch {
  opacity?: number;
  width?: TweenDimension;
  height?: TweenDimension;
  minWidth?: TweenDimension;
  minHeight?: TweenDimension;
  maxWidth?: TweenDimension;
  maxHeight?: TweenDimension;
  top?: TweenDimension;
  right?: TweenDimension;
  bottom?: TweenDimension;
  left?: TweenDimension;
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  flexGrow?: number;
  backgroundColor?: ColorInput;
  color?: ColorInput;
}

export interface TweenOptions {
  duration?: number;
  delay?: number;
  easing?: EasingName | EasingFunction;
  repeat?: number;
  yoyo?: boolean;
  loop?: boolean;
  from?: TweenStylePatch;
  onUpdate?: (progress: number) => void;
  onComplete?: () => void;
}

export type TweenProperty = keyof TweenStylePatch;

const COLOR_PROPERTIES = new Set<string>(['color', 'backgroundColor']);
const PERCENT_PROPERTIES = new Set<string>([
  'width',
  'height',
  'minWidth',
  'minHeight',
  'maxWidth',
  'maxHeight',
  'top',
  'right',
  'bottom',
  'left'
]);

interface ParsedAnimated {
  kind: 'number' | 'percent' | 'color';
  values: number[];
}

function parseAnimatedValue(prop: string, raw: unknown): ParsedAnimated | null {
  if (raw === undefined || raw === null || raw === 'auto') return null;
  if (COLOR_PROPERTIES.has(prop)) {
    const rgba = parseColor(raw as ColorInput);
    return { kind: 'color', values: [...rgba] };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) throw new Error(`Invalid tween value for "${prop}": ${raw}`);
    return { kind: 'number', values: [raw] };
  }
  if (typeof raw === 'string') {
    const match = raw.trim().match(/^(-?(?:\d+\.?\d*|\.\d+))%$/);
    if (match) {
      if (!PERCENT_PROPERTIES.has(prop)) {
        throw new Error(`Percent tween value is not supported for "${prop}"`);
      }
      return { kind: 'percent', values: [parseFloat(match[1])] };
    }
  }
  throw new Error(`Invalid tween value for "${prop}": ${String(raw)}`);
}

function readCurrent(style: Style | undefined, prop: string): unknown {
  const value = style ? (style as Record<string, unknown>)[prop] : undefined;
  if (value !== undefined) return value;
  if (prop === 'opacity') return 1;
  return undefined;
}

function resolveEasing(easing: EasingName | EasingFunction | undefined): EasingFunction {
  if (!easing) return EASINGS.quadOut;
  if (typeof easing === 'function') return easing;
  const fn = EASINGS[easing];
  if (!fn) throw new Error(`Unknown easing "${easing}"`);
  return fn;
}

export function createStyleTween(
  id: string,
  to: TweenStylePatch,
  currentStyle: Style | undefined,
  options: TweenOptions,
  applyPatch: (patch: Partial<Style>) => void
): Tween {
  const entries = Object.entries(to).filter(([, value]) => value !== undefined) as [
    TweenProperty,
    unknown
  ][];
  if (entries.length === 0) throw new Error('tween() requires at least one property');
  const fromPatch = options.from as Record<string, unknown> | undefined;

  const tracks = entries.map(([prop]) => {
    const rawFrom =
      fromPatch && fromPatch[prop] !== undefined ? fromPatch[prop] : readCurrent(currentStyle, prop);
    const from = parseAnimatedValue(prop, rawFrom);
    const target = parseAnimatedValue(prop, to[prop]);
    if (!target) throw new Error(`Cannot tween "${prop}" on "${id}": target value is empty`);
    if (!from) {
      throw new Error(
        `Cannot tween "${prop}" on "${id}": current value is not animatable; pass options.from`
      );
    }
    if (from.kind !== target.kind) {
      throw new Error(
        `Cannot tween "${prop}" on "${id}": cannot interpolate ${from.kind} to ${target.kind}`
      );
    }
    if (from.values.length !== target.values.length) {
      throw new Error(`Cannot tween "${prop}" on "${id}": value shape mismatch`);
    }
    return { prop, from, to: target };
  });

  const apply = (progress: number) => {
    const patch: Record<string, unknown> = {};
    for (const track of tracks) {
      const values = track.from.values.map(
        (start, i) => start + (track.to.values[i] - start) * progress
      );
      if (track.to.kind === 'color') {
        patch[track.prop] = values.map((v) => Math.max(0, Math.min(1, v)));
      } else if (track.to.kind === 'percent') {
        patch[track.prop] = `${values[0]}%`;
      } else {
        patch[track.prop] = values[0];
      }
    }
    applyPatch(patch as Partial<Style>);
  };

  apply(0);
  return new Tween(
    {
      duration: options.duration ?? 300,
      delay: options.delay,
      easing: resolveEasing(options.easing),
      repeat: options.repeat,
      yoyo: options.yoyo,
      loop: options.loop,
      onUpdate: options.onUpdate,
      onComplete: options.onComplete
    },
    apply
  );
}
