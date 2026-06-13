// Process-wide singleton handle to the repositories. Cached on globalThis so
// Next.js dev HMR reuses one in-memory store across module reloads.
import type { Repositories } from '@/core/repos';
import { createRepositories } from './bootstrap';

const GLOBAL_KEY = '__sahaj_repositories__';

type Holder = { promise?: Promise<Repositories> };

function holder(): Holder {
  const g = globalThis as unknown as Record<string, Holder | undefined>;
  let h = g[GLOBAL_KEY];
  if (!h) {
    h = {};
    g[GLOBAL_KEY] = h;
  }
  return h;
}

export function getRepositories(): Promise<Repositories> {
  const h = holder();
  if (!h.promise) {
    h.promise = createRepositories();
  }
  return h.promise;
}
