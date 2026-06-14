// In-memory repository implementations (mock mode). State persists for the
// process lifetime. Reads and writes clone their payloads so callers can never
// mutate stored state in place (immutability — CLAUDE.md coding style).
import type {
  CatalogRepo,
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
  Product,
  PurchaseEvent,
  SkipEvent,
} from '@/core/types';

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class MemoryHouseholdRepo implements HouseholdRepo {
  private readonly store = new Map<string, HouseholdProfile>();

  async get(householdId: string): Promise<HouseholdProfile | null> {
    const found = this.store.get(householdId);
    return found ? clone(found) : null;
  }

  async put(profile: HouseholdProfile): Promise<HouseholdProfile> {
    this.store.set(profile.household_id, clone(profile));
    return clone(profile);
  }

  async listAll(): Promise<HouseholdProfile[]> {
    // Deterministic order by id so the switcher list is stable.
    return [...this.store.values()]
      .sort((a, b) => a.household_id.localeCompare(b.household_id))
      .map(clone);
  }
}

export class MemoryCatalogRepo implements CatalogRepo {
  private readonly store = new Map<string, Product>();

  constructor(products: Product[]) {
    for (const p of products) this.store.set(p.product_id, clone(p));
  }

  async listAll(): Promise<Product[]> {
    return [...this.store.values()].map(clone);
  }

  async get(productId: string): Promise<Product | null> {
    const found = this.store.get(productId);
    return found ? clone(found) : null;
  }

  async getMany(productIds: string[]): Promise<Product[]> {
    const out: Product[] = [];
    for (const id of productIds) {
      const found = this.store.get(id);
      if (found) out.push(clone(found));
    }
    return out;
  }
}

export class MemoryPantryRepo implements PantryRepo {
  // keyed by `${household_id}::${sku}`
  private readonly store = new Map<string, PantryState>();

  private key(householdId: string, sku: string): string {
    return `${householdId}::${sku}`;
  }

  async listByHousehold(householdId: string): Promise<PantryState[]> {
    return [...this.store.values()]
      .filter((s) => s.household_id === householdId)
      .map(clone);
  }

  async get(householdId: string, sku: string): Promise<PantryState | null> {
    const found = this.store.get(this.key(householdId, sku));
    return found ? clone(found) : null;
  }

  async putMany(states: PantryState[]): Promise<void> {
    for (const s of states) this.store.set(this.key(s.household_id, s.sku), clone(s));
  }

  async upsert(state: PantryState): Promise<void> {
    this.store.set(this.key(state.household_id, state.sku), clone(state));
  }
}

export class MemoryRuleRepo implements RuleRepo {
  private readonly store: FeedbackRule[] = [];

  async listByHousehold(householdId: string): Promise<FeedbackRule[]> {
    return this.store.filter((r) => r.household_id === householdId).map(clone);
  }

  async add(rule: FeedbackRule): Promise<FeedbackRule> {
    this.store.push(clone(rule));
    return clone(rule);
  }
}

export class MemoryOrderRepo implements OrderRepo {
  private readonly store = new Map<string, Order>();

  async add(order: Order): Promise<Order> {
    this.store.set(order.order_id, clone(order));
    return clone(order);
  }

  async get(orderId: string): Promise<Order | null> {
    const found = this.store.get(orderId);
    return found ? clone(found) : null;
  }

  async listByHousehold(householdId: string): Promise<Order[]> {
    return [...this.store.values()]
      .filter((o) => o.household_id === householdId)
      .map(clone);
  }
}

export class MemoryDraftRepo implements DraftRepo {
  private readonly store = new Map<string, DraftBasket>();

  async get(householdId: string): Promise<DraftBasket | null> {
    const found = this.store.get(householdId);
    return found ? clone(found) : null;
  }

  async put(draft: DraftBasket): Promise<DraftBasket> {
    this.store.set(draft.household_id, clone(draft));
    return clone(draft);
  }

  async clear(householdId: string): Promise<void> {
    this.store.delete(householdId);
  }
}

export class MemoryPurchaseEventRepo implements PurchaseEventRepo {
  private readonly store: PurchaseEvent[] = [];

  constructor(events: PurchaseEvent[]) {
    for (const e of events) this.store.push(clone(e));
  }

  async listByHousehold(householdId: string): Promise<PurchaseEvent[]> {
    return this.store.filter((e) => e.household_id === householdId).map(clone);
  }

  async add(event: PurchaseEvent): Promise<void> {
    this.store.push(clone(event));
  }
}

export class MemorySkipEventRepo implements SkipEventRepo {
  private readonly store: SkipEvent[] = [];

  async listByHousehold(householdId: string): Promise<SkipEvent[]> {
    return this.store.filter((e) => e.household_id === householdId).map(clone);
  }

  async add(event: SkipEvent): Promise<void> {
    this.store.push(clone(event));
  }
}

export class MemoryInteractionEventRepo implements InteractionEventRepo {
  private readonly store: InteractionEvent[] = [];

  async listByHousehold(householdId: string): Promise<InteractionEvent[]> {
    return this.store.filter((e) => e.household_id === householdId).map(clone);
  }

  async add(event: InteractionEvent): Promise<void> {
    this.store.push(clone(event));
  }
}
