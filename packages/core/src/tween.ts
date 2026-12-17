export type EasingFunction = (t: number) => number;

export type EasingName =
  | 'linear'
  | 'quadIn'
  | 'quadOut'
  | 'quadInOut'
  | 'cubicIn'
  | 'cubicOut'
  | 'cubicInOut'
  | 'backOut'
  | 'bounceOut'
  | 'elasticOut';

const bounceOut: EasingFunction = (k) => {
  if (k < 1 / 2.75) return 7.5625 * k * k;
  if (k < 2 / 2.75) return 7.5625 * (k -= 1.5 / 2.75) * k + 0.75;
  if (k < 2.5 / 2.75) return 7.5625 * (k -= 2.25 / 2.75) * k + 0.9375;
  return 7.5625 * (k -= 2.625 / 2.75) * k + 0.984375;
};

export const EASINGS: Record<EasingName, EasingFunction> = {
  linear: (k) => k,
  quadIn: (k) => k * k,
  quadOut: (k) => k * (2 - k),
  quadInOut: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
  cubicIn: (k) => k * k * k,
  cubicOut: (k) => 1 - Math.pow(1 - k, 3),
  cubicInOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  backOut: (k) => {
    const c = 1.70158;
    const t = k - 1;
    return 1 + (c + 1) * t * t * t + c * t * t;
  },
  bounceOut,
  elasticOut: (k) => {
    if (k === 0 || k === 1) return k;
    return Math.pow(2, -10 * k) * Math.sin(((k - 0.1) * (2 * Math.PI)) / 0.4) + 1;
  }
};

export interface TweenConfig {
  duration: number;
  delay?: number;
  easing?: EasingFunction;
  repeat?: number;
  yoyo?: boolean;
  loop?: boolean;
  onUpdate?: (progress: number) => void;
  onComplete?: () => void;
}

export class Tween {
  private readonly duration: number;
  private elapsed = 0;
  private delayLeft: number;
  private loopsLeft: number;
  private direction: 1 | -1 = 1;
  private stopped = false;
  private done = false;

  constructor(
    private readonly config: TweenConfig,
    private readonly apply: (progress: number) => void
  ) {
    this.duration = Math.max(0, config.duration);
    this.delayLeft = Math.max(0, config.delay ?? 0);
    this.loopsLeft = config.loop ? Infinity : Math.max(0, config.repeat ?? 0);
  }

  get finished(): boolean {
    return this.done || this.stopped;
  }

  stop(): void {
    this.stopped = true;
  }

  update(dt: number): boolean {
    if (this.stopped || this.done) return false;
    let remaining = Math.max(0, dt);
    if (this.delayLeft > 0) {
      if (remaining < this.delayLeft) {
        this.delayLeft -= remaining;
        return true;
      }
      remaining -= this.delayLeft;
      this.delayLeft = 0;
    }
    if (this.duration <= 0) {
      this.finish(this.direction === 1 ? 1 : 0);
      return false;
    }
    this.elapsed += remaining;
    while (this.elapsed >= this.duration) {
      if (this.loopsLeft > 0) {
        if (this.loopsLeft !== Infinity) this.loopsLeft--;
        this.elapsed -= this.duration;
        if (this.config.yoyo) this.direction = this.direction === 1 ? -1 : 1;
      } else {
        this.elapsed = this.duration;
        this.finish(this.direction === 1 ? 1 : 0);
        return false;
      }
    }
    const raw =
      this.direction === 1 ? this.elapsed / this.duration : 1 - this.elapsed / this.duration;
    this.applyProgress(raw);
    return true;
  }

  private finish(raw: number): void {
    this.done = true;
    this.applyProgress(raw);
    this.config.onComplete?.();
  }

  private applyProgress(raw: number): void {
    const eased = this.config.easing ? this.config.easing(raw) : raw;
    this.apply(eased);
    this.config.onUpdate?.(raw);
  }
}

export class TweenManager {
  private tweens: Tween[] = [];

  add(tween: Tween): Tween {
    this.tweens.push(tween);
    return tween;
  }

  update(dt: number): void {
    if (this.tweens.length === 0) return;
    const current = this.tweens;
    this.tweens = [];
    for (const tween of current) {
      if (tween.update(dt)) this.tweens.push(tween);
    }
  }

  clear(): void {
    for (const tween of this.tweens) tween.stop();
    this.tweens.length = 0;
  }

  get size(): number {
    return this.tweens.length;
  }
}
