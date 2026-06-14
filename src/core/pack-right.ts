// Pack-right — recommend the pack size that matches the household's real
// consumption pace. Too-small packs mean constant reorders (trip cost + the
// "ran out again" frustration); too-big packs mean spoilage for perishables.
// We size the pack to a target reorder cadence, capped by shelf life for
// perishables. Pure + deterministic.

export type PackVerdict = 'too_small' | 'good' | 'too_big';

export interface PackFit {
  /** Days one current pack lasts at the consumption rate. */
  days_per_pack: number;
  /** Implied reorder trips per 30 days at the current pack. */
  reorders_per_month: number;
  /** Units that would last ~the target cadence (shelf-life capped). */
  ideal_pack_units: number;
  verdict: PackVerdict;
  /** 0..1 spoilage risk for perishables (pack outlasts shelf life). */
  waste_risk: number;
  rationale: string;
}

export interface PackFitInput {
  ratePerDay: number;
  /** Current pack size in consumption units (e.g. 1L milk = 1.0). */
  currentPackUnits: number;
  perishable: boolean;
  /** Shelf life in days (perishables only). */
  shelfLifeDays?: number;
  /** Desired reorder cadence in days (how often you'd like to restock). */
  targetCadenceDays?: number;
}

export function packFit(input: PackFitInput): PackFit {
  const rate = Math.max(1e-6, input.ratePerDay);
  const pack = Math.max(1e-6, input.currentPackUnits);
  const targetCadence = input.targetCadenceDays ?? 7;
  const shelf = input.perishable ? Math.max(1, input.shelfLifeDays ?? 7) : Infinity;

  const daysPerPack = pack / rate;
  const reordersPerMonth = 30 / daysPerPack;

  // Ideal pack lasts the target cadence, but never longer than shelf life.
  const idealDays = Math.min(targetCadence, shelf);
  const idealPack = rate * idealDays;

  // Waste risk: how much the pack overshoots shelf life.
  const wasteRisk = input.perishable && Number.isFinite(shelf)
    ? clamp01((daysPerPack - shelf) / shelf)
    : 0;

  let verdict: PackVerdict = 'good';
  let rationale = 'This pack size matches how fast you get through it.';
  if (input.perishable && daysPerPack > shelf * 1.15) {
    verdict = 'too_big';
    rationale = `One pack lasts ~${Math.round(daysPerPack)}d but stays good ~${Math.round(shelf)}d — a smaller pack means less waste.`;
  } else if (daysPerPack < targetCadence * 0.55) {
    verdict = 'too_small';
    rationale = `You finish a pack in ~${Math.round(daysPerPack)}d (~${reordersPerMonth.toFixed(0)} reorders/mo) — a bigger pack means fewer trips.`;
  }

  return {
    days_per_pack: daysPerPack,
    reorders_per_month: reordersPerMonth,
    ideal_pack_units: idealPack,
    verdict,
    waste_risk: wasteRisk,
    rationale,
  };
}

function clamp01(x: number): number {
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}
