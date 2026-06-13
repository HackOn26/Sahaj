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
