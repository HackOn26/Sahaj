// Disk-backed repository implementations over a single JsonDb. Every mutation
// updates the in-memory collection and flushes to disk, so households, orders,
// purchase history and pantry survive restarts (and new households "stick").
// Reads clone their payloads (immutability — CLAUDE.md coding style).
import type {
  DraftRepo,
  HouseholdRepo,
  InteractionEventRepo,
  OrderRepo,
  PantryRepo,
  PurchaseEventRepo,
  RuleRepo,
  SkipEventRepo,
} from '@/core/repos';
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
import type { JsonDb } from './json-db';

function clone<T>(v: T): T {
  return structuredClone(v);
}

export class DiskHouseholdRepo implements HouseholdRepo {
  constructor(private readonly db: JsonDb) {}
  async get(householdId: string): Promise<HouseholdProfile | null> {
    const found = this.db.data.households.find((h) => h.household_id === householdId);
    return found ? clone(found) : null;
  }
  async put(profile: HouseholdProfile): Promise<HouseholdProfile> {
    const list = this.db.data.households;
    const i = list.findIndex((h) => h.household_id === profile.household_id);
    if (i >= 0) list[i] = clone(profile);
    else list.push(clone(profile));
    await this.db.save();
    return clone(profile);
  }
  async listAll(): Promise<HouseholdProfile[]> {
    return this.db.data.households
      .slice()
      .sort((a, b) => a.household_id.localeCompare(b.household_id))
      .map(clone);
  }
}

export class DiskPantryRepo implements PantryRepo {
  constructor(private readonly db: JsonDb) {}
  async listByHousehold(householdId: string): Promise<PantryState[]> {
    return this.db.data.pantry.filter((s) => s.household_id === householdId).map(clone);
  }
  async get(householdId: string, sku: string): Promise<PantryState | null> {
    const found = this.db.data.pantry.find((s) => s.household_id === householdId && s.sku === sku);
    return found ? clone(found) : null;
  }
  async putMany(states: PantryState[]): Promise<void> {
    const households = new Set(states.map((s) => s.household_id));
    this.db.data.pantry = this.db.data.pantry.filter((s) => !households.has(s.household_id));
    this.db.data.pantry.push(...states.map(clone));
    await this.db.save();
  }
  async upsert(state: PantryState): Promise<void> {
    const i = this.db.data.pantry.findIndex(
      (s) => s.household_id === state.household_id && s.sku === state.sku,
    );
    if (i >= 0) this.db.data.pantry[i] = clone(state);
    else this.db.data.pantry.push(clone(state));
    await this.db.save();
  }
}

export class DiskRuleRepo implements RuleRepo {
  constructor(private readonly db: JsonDb) {}
  async listByHousehold(householdId: string): Promise<FeedbackRule[]> {
    return this.db.data.rules.filter((r) => r.household_id === householdId).map(clone);
  }
  async add(rule: FeedbackRule): Promise<FeedbackRule> {
    this.db.data.rules.push(clone(rule));
    await this.db.save();
    return clone(rule);
  }
}

export class DiskOrderRepo implements OrderRepo {
  constructor(private readonly db: JsonDb) {}
  async add(order: Order): Promise<Order> {
    this.db.data.orders.push(clone(order));
    await this.db.save();
    return clone(order);
  }
  async get(orderId: string): Promise<Order | null> {
    const found = this.db.data.orders.find((o) => o.order_id === orderId);
    return found ? clone(found) : null;
  }
  async listByHousehold(householdId: string): Promise<Order[]> {
    return this.db.data.orders
      .filter((o) => o.household_id === householdId)
      .sort((a, b) => a.confirmed_at.localeCompare(b.confirmed_at))
      .map(clone);
  }
}

export class DiskDraftRepo implements DraftRepo {
  constructor(private readonly db: JsonDb) {}
  async get(householdId: string): Promise<DraftBasket | null> {
    const found = this.db.data.drafts.find((d) => d.household_id === householdId);
    return found ? clone(found) : null;
  }
  async put(draft: DraftBasket): Promise<DraftBasket> {
    this.db.data.drafts = this.db.data.drafts.filter((d) => d.household_id !== draft.household_id);
    this.db.data.drafts.push(clone(draft));
    await this.db.save();
    return clone(draft);
  }
  async clear(householdId: string): Promise<void> {
    this.db.data.drafts = this.db.data.drafts.filter((d) => d.household_id !== householdId);
    await this.db.save();
  }
}

export class DiskPurchaseEventRepo implements PurchaseEventRepo {
  constructor(private readonly db: JsonDb) {}
  async listByHousehold(householdId: string): Promise<PurchaseEvent[]> {
    return this.db.data.purchases.filter((e) => e.household_id === householdId).map(clone);
  }
  async add(event: PurchaseEvent): Promise<void> {
    this.db.data.purchases.push(clone(event));
    await this.db.save();
  }
}

export class DiskSkipEventRepo implements SkipEventRepo {
  constructor(private readonly db: JsonDb) {}
  async listByHousehold(householdId: string): Promise<SkipEvent[]> {
    return this.db.data.skips.filter((e) => e.household_id === householdId).map(clone);
  }
  async add(event: SkipEvent): Promise<void> {
    this.db.data.skips.push(clone(event));
    await this.db.save();
  }
}

export class DiskInteractionEventRepo implements InteractionEventRepo {
  constructor(private readonly db: JsonDb) {}
  async listByHousehold(householdId: string): Promise<InteractionEvent[]> {
    return this.db.data.interactions.filter((e) => e.household_id === householdId).map(clone);
  }
  async add(event: InteractionEvent): Promise<void> {
    this.db.data.interactions.push(clone(event));
    await this.db.save();
  }
}
