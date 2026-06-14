// The seeded demo household, home_001 (§2).
import type { HouseholdProfile } from '../src/core/types';

export const DEMO_HOUSEHOLD: HouseholdProfile = {
  household_id: 'home_001',
  name: 'The Sharmas',
  members: [
    {
      user_id: 'user_1',
      name: 'Mom',
      diet: ['vegetarian'],
      allergies: ['peanut'],
      spending_limit: 2000,
    },
    {
      user_id: 'user_2',
      name: 'Dad',
      allergies: [],
    },
    {
      user_id: 'user_3',
      name: 'Son',
      diet: ['vegetarian'],
      spending_limit: 500,
    },
  ],
  diet: ['vegetarian'],
  allergies: ['peanut'],
  brand_locks: {
    milk: 'Amul Taaza',
    toothpaste: 'Colgate',
  },
  substitution_policy: 'ask_before_substitute',
  monthly_budget_hint: 6000,
  category_criticality: {
    milk: 'high',
    atta: 'high',
    rice: 'medium',
    oil: 'medium',
    bread: 'medium',
    detergent: 'medium',
    coffee: 'medium',
    curd: 'medium',
    paneer: 'medium',
    chips: 'low',
    namkeen: 'low',
    biscuits: 'low',
    chocolate: 'low',
    popcorn: 'low',
    ice_cream: 'low',
    dessert: 'low',
    soft_drink: 'low',
  },
  autopilot: {
    // Essentials - high frequency items (auto-add)
    milk: 'prefill',
    bread: 'prefill',
    atta: 'prefill',
    rice: 'prefill',
    oil: 'prefill',
    eggs: 'prefill',
    butter: 'prefill',
    // Perishables start cautious (suggest) — the household eyeballs fresh items.
    // Earned autopilot graduates these to auto-fill once the cadence proves
    // regular (curd + vegetable demo this on /insights).
    curd: 'suggest',

    // Regular items - medium frequency (auto-add)
    cheese: 'prefill',
    paneer: 'prefill',
    spread: 'prefill',
    coffee: 'prefill',
    tea: 'prefill',
    detergent: 'prefill',
    soap: 'prefill',
    toothpaste: 'prefill',
    shampoo: 'prefill',
    
    // Snacks - preference based (suggest)
    chips: 'suggest',
    namkeen: 'suggest',
    biscuits: 'suggest',
    chocolate: 'suggest',
    popcorn: 'suggest',
    dryfruit: 'suggest',
    
    // Beverages - preference based (suggest)
    soft_drink: 'suggest',
    juice: 'suggest',
    water: 'suggest',
    
    // Packaged food - occasional (suggest)
    noodles: 'suggest',
    pasta: 'suggest',
    soup: 'suggest',
    ice_cream: 'suggest',
    dessert: 'suggest',
    
    // Fresh produce - varies greatly (suggest)
    fruit: 'suggest',
    vegetable: 'suggest',
    
    // Cleaning - regular but varies (prefill)
    sanitizer: 'prefill',
    handwash: 'prefill',
    cleaner: 'prefill',
    tissues: 'prefill',
    
    // Other items (suggest)
    disposables: 'suggest',
    ice: 'suggest',
    thermometer: 'suggest',
    ors: 'suggest',
    stationery: 'suggest',
  },
  society_mode: false,
};
