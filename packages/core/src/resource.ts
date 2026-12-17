export type ResourceState = 'idle' | 'loading' | 'ready' | 'error';

export interface ResourceEntry<T> {
  state: ResourceState;
  value?: T;
  error?: unknown;
}

export class ResourceCache<T> {
  private entries = new Map<string, ResourceEntry<T>>();
  private pending = new Map<string, Promise<T>>();

  constructor(private readonly loader: (key: string) => Promise<T>) {}

  getState(key: string): ResourceState {
    return this.entries.get(key)?.state ?? 'idle';
  }

  get(key: string): T | undefined {
    return this.entries.get(key)?.value;
  }

  load(key: string): Promise<T> {
    const existing = this.entries.get(key);
    if (existing?.state === 'ready') return Promise.resolve(existing.value as T);
    const inflight = this.pending.get(key);
    if (inflight) return inflight;

    this.entries.set(key, { state: 'loading' });
    const promise = this.loader(key)
      .then((value) => {
        this.entries.set(key, { state: 'ready', value });
        this.pending.delete(key);
        return value;
      })
      .catch((error) => {
        this.entries.set(key, { state: 'error', error });
        this.pending.delete(key);
        throw error;
      });
    this.pending.set(key, promise);
    return promise;
  }

  delete(key: string): void {
    this.entries.delete(key);
    this.pending.delete(key);
  }

  clear(): void {
    this.entries.clear();
    this.pending.clear();
  }
}
