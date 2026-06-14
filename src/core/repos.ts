// Repository interfaces — data access contracts only, no implementations.
// In-memory impls live in src/infra/memory; DynamoDB impls arrive in M8.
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
} from './types';

export interface HouseholdRepo {
  get(householdId: string): Promise<HouseholdProfile | null>;
  put(profile: HouseholdProfile): Promise<HouseholdProfile>;
  /** All seeded/created households — backs the (no-auth) persona switcher. */
  listAll(): Promise<HouseholdProfile[]>;
}

export interface CatalogRepo {
  listAll(): Promise<Product[]>;
  get(productId: string): Promise<Product | null>;
  getMany(productIds: string[]): Promise<Product[]>;
}

export interface PantryRepo {
  listByHousehold(householdId: string): Promise<PantryState[]>;
  get(householdId: string, sku: string): Promise<PantryState | null>;
  putMany(states: PantryState[]): Promise<void>;
  upsert(state: PantryState): Promise<void>;
}

export interface RuleRepo {
  listByHousehold(householdId: string): Promise<FeedbackRule[]>;
  add(rule: FeedbackRule): Promise<FeedbackRule>;
}

export interface OrderRepo {
  add(order: Order): Promise<Order>;
  get(orderId: string): Promise<Order | null>;
  listByHousehold(householdId: string): Promise<Order[]>;
}

export interface DraftRepo {
  get(householdId: string): Promise<DraftBasket | null>;
  put(draft: DraftBasket): Promise<DraftBasket>;
  clear(householdId: string): Promise<void>;
}

export interface PurchaseEventRepo {
  listByHousehold(householdId: string): Promise<PurchaseEvent[]>;
  add(event: PurchaseEvent): Promise<void>;
}

export interface SkipEventRepo {
  listByHousehold(householdId: string): Promise<SkipEvent[]>;
  add(event: SkipEvent): Promise<void>;
}

/** Append-only stream of in-app reactions — the source for behavioural signals. */
export interface InteractionEventRepo {
  listByHousehold(householdId: string): Promise<InteractionEvent[]>;
  add(event: InteractionEvent): Promise<void>;
}

/** Aggregate handle to every repository, passed to route handlers/services. */
export interface Repositories {
  households: HouseholdRepo;
  catalog: CatalogRepo;
  pantry: PantryRepo;
  rules: RuleRepo;
  orders: OrderRepo;
  drafts: DraftRepo;
  purchases: PurchaseEventRepo;
  skips: SkipEventRepo;
  interactions: InteractionEventRepo;
}
