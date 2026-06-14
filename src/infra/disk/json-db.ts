// Disk-backed durable store. Holds the mutable, household-scoped collections in
// memory and flushes them to a single JSON file (atomic temp+rename, serialised
// writes). The catalog is NOT stored here — it is large and read-only, loaded
// from the seed each boot. This is the "keep it on disk for now" persistence;
// the same repo interfaces (src/core/repos.ts) get a Postgres/AWS impl later.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type {
  DraftBasket,
  FeedbackRule,
  HouseholdProfile,
  InteractionEvent,
  Order,
  PantryState,
  PurchaseEvent,
  SkipEvent,
} from '@/core/types';

export interface DbData {
  households: HouseholdProfile[];
  pantry: PantryState[];
  rules: FeedbackRule[];
  orders: Order[];
  drafts: DraftBasket[];
  purchases: PurchaseEvent[];
  skips: SkipEvent[];
  interactions: InteractionEvent[];
}

export class JsonDb {
  private saving: Promise<void> = Promise.resolve();

  constructor(
    private readonly path: string,
    public readonly data: DbData,
  ) {}

  static async load(path: string): Promise<JsonDb | null> {
    try {
      const raw = await readFile(path, 'utf-8');
      const data = JSON.parse(raw) as DbData;
      data.interactions ??= []; // backfill for stores written before this collection existed
      return new JsonDb(path, data);
    } catch {
      return null; // no file yet → caller seeds a fresh store
    }
  }

  /** Persist the current state. Writes are serialised; failures never throw. */
  save(): Promise<void> {
    this.saving = this.saving
      .then(async () => {
        await mkdir(dirname(this.path), { recursive: true });
        const tmp = `${this.path}.tmp`;
        await writeFile(tmp, JSON.stringify(this.data));
        await rename(tmp, this.path);
      })
      .catch(() => {
        // Best-effort persistence — a write failure must not break a request.
      });
    return this.saving;
  }
}
