// The seeded demo household, home_001 (§2).
import type { HouseholdProfile } from '../src/core/types';

export const DEMO_HOUSEHOLD: HouseholdProfile = {
  household_id: 'home_001',
  members: ['user_1', 'user_2', 'user_3'],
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
    coffee: 'suggest',
    chips: 'off',
    namkeen: 'off',
  },
};
