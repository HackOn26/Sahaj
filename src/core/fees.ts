// Fee constants and total computation (§5.3 step 9). All-fees-in pricing.
import type { Totals } from './types';

export const FEES = {
  delivery_fee: 25,
  handling_fee: 10,
  platform_fee: 5,
} as const;

export function computeTotals(itemsTotal: number): Totals {
  const items = Math.round(itemsTotal);
  return {
    items,
    delivery_fee: FEES.delivery_fee,
    handling_fee: FEES.handling_fee,
    platform_fee: FEES.platform_fee,
    payable: items + FEES.delivery_fee + FEES.handling_fee + FEES.platform_fee,
  };
}
