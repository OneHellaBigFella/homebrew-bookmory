import { useSyncExternalStore } from 'react';

/** Tiny observable store for app-wide status (sync, enrichment). */
export function createStore<T>(initial: T) {
  let state = initial;
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set: (patch: Partial<T>) => { state = { ...state, ...patch }; subs.forEach((f) => f()); },
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    use(): T { return useSyncExternalStore(this.subscribe, this.get, this.get); },
  };
}
