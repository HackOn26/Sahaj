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
    milk: 'prefill',
    atta: 'prefill',
    bread: 'prefill',
    detergent: 'prefill',
    rice: 'prefill',
    // Perishables start cautious — the household likes to eyeball fresh items.
    // Earned autopilot can graduate these once the cadence proves regular.
    curd: 'suggest',
    vegetable: 'suggest',
    coffee: 'suggest',
    chips: 'off',
    namkeen: 'off',
  },
  society_mode: false,
};
