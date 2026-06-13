export { solve, type SolveInput } from './solve';
export { computeSwaps, type SwapContext } from './swaps';
export {
  buildDietary,
  daysUntilExpiry,
  filterCandidates,
  passesFilter,
  type FilterContext,
  FRESHNESS_EXCLUDE_DAYS,
  FRESHNESS_PENALTY_DAYS,
} from './filter';
export {
  affinity,
  freshnessFactor,
  lineConfidence,
  utility,
} from './score';
export { repairBudget, type RepairLine, type RepairResult } from './budget';
