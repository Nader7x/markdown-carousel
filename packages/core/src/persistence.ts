export const DEFAULT_MAX_PERSISTED_ENTRIES = 200;
export const DEFAULT_STORAGE_KEY = 'mdc-slide-state-v1';

/**
 * Bounded LRU slide-position store preventing unbounded localStorage/sessionStorage growth.
 */
export class BoundedSlideStateStore {
  private readonly map = new Map<string, number>();

  constructor(private readonly maxEntries = DEFAULT_MAX_PERSISTED_ENTRIES) {}

  get(key: string): number | undefined {
    const val = this.map.get(key);
    if (val === undefined) {
      return undefined;
    }
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, index: number): void {
    if (!key || !Number.isFinite(index) || index < 0) {
      return;
    }
    const intIndex = Math.trunc(index);
    if (this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, intIndex);

    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      this.map.delete(oldestKey);
    }
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }

  toJSON(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.map.entries()) {
      out[k] = v;
    }
    return out;
  }

  static fromJSON(
    raw: unknown,
    maxEntries = DEFAULT_MAX_PERSISTED_ENTRIES,
  ): BoundedSlideStateStore {
    const store = new BoundedSlideStateStore(maxEntries);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return store;
    }
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        store.set(key, value);
      }
    }
    return store;
  }
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

/**
 * Safely loads a bounded slide state store from `localStorage`/`sessionStorage`,
 * falling back to an empty store when storage is unavailable or corrupted.
 */
export function loadPersistedSlideState(
  storage: StorageLike | null | undefined,
  storageKey = DEFAULT_STORAGE_KEY,
  maxEntries = DEFAULT_MAX_PERSISTED_ENTRIES,
): BoundedSlideStateStore {
  if (!storage) {
    return new BoundedSlideStateStore(maxEntries);
  }
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) {
      return new BoundedSlideStateStore(maxEntries);
    }
    return BoundedSlideStateStore.fromJSON(JSON.parse(raw), maxEntries);
  } catch {
    return new BoundedSlideStateStore(maxEntries);
  }
}

/**
 * Safely persists a bounded slide state store without throwing in sandboxed webviews.
 */
export function savePersistedSlideState(
  storage: StorageLike | null | undefined,
  store: BoundedSlideStateStore,
  storageKey = DEFAULT_STORAGE_KEY,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(storageKey, JSON.stringify(store.toJSON()));
  } catch {
    // Ignore quota or security errors gracefully.
  }
}

/**
 * Safely clears persisted slide state from storage.
 */
export function clearPersistedSlideState(
  storage: StorageLike | null | undefined,
  storageKey = DEFAULT_STORAGE_KEY,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(storageKey);
  } catch {
    // Ignore security errors gracefully.
  }
}
