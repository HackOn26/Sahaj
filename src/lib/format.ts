// Small display formatting helpers (client + server safe).

export function rupees(n: number): string {
  return `₹${Math.round(n)}`;
}

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export function confidenceLevel(n: number): ConfidenceLevel {
  if (n >= 0.75) return 'High';
  if (n >= 0.5) return 'Medium';
  return 'Low';
}

/** Real measured assembly time → "0.3s" (min 0.1s so it never reads as zero). */
export function assemblySeconds(ms: number): string {
  return `${Math.max(0.1, ms / 1000).toFixed(1)}s`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** ISO date → "16 Jun" (UTC, locale-independent for determinism). */
export function formatBestBefore(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''}`.trim();
}

/** Friendly label for a swap axis. */
export function swapAxisLabel(axis: string): string {
  switch (axis) {
    case 'cheaper':
      return 'Cheaper';
    case 'premium':
      return 'Premium';
    case 'usual':
      return 'Your usual';
    case 'bigger_pack':
      return 'Bigger pack';
    default:
      return axis;
  }
}
