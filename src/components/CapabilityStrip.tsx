// A classy, minimal "what Sahaj does" strip — shown on the basket empty state
// so a first-time viewer can see the breadth of the engine before any basket
// exists. Real capabilities only, no fabricated metrics.
import { Boxes, CalendarClock, Coins, ShieldCheck, Sparkles, Users } from 'lucide-react';

interface Capability {
  icon: typeof Boxes;
  title: string;
  detail: string;
}

const CAPABILITIES: Capability[] = [
  {
    icon: Boxes,
    title: 'Pantry twin',
    detail: 'Learns what you keep at home from your orders — no manual entry.',
  },
  {
    icon: CalendarClock,
    title: 'Predictive trip',
    detail: 'Forecasts your next shop and what runs low, with honest ranges.',
  },
  {
    icon: Coins,
    title: 'Budget-true solver',
    detail: 'Deterministic picks that respect your cap and all-in price.',
  },
  {
    icon: Sparkles,
    title: 'Co-purchase',
    detail: 'Surfaces what you usually add alongside the basket.',
  },
  {
    icon: ShieldCheck,
    title: 'Allergy-safe',
    detail: 'Allergens filtered at retrieval and re-checked in the basket.',
  },
  {
    icon: Users,
    title: 'Multi-household',
    detail: 'One engine, personalised per home — switch to compare.',
  },
];

export function CapabilityStrip() {
  return (
    <div className="swiss-card">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4" style={{ color: 'var(--brand)' }} aria-hidden />
        <div className="t-h3">What Sahaj does for you</div>
      </div>
      <p className="mt-1 t-small t-muted">The intelligence behind every basket — running quietly in the background.</p>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CAPABILITIES.map((c) => (
          <li key={c.title} className="flex items-start gap-2.5">
            <span
              className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
              aria-hidden
            >
              <c.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="t-small font-medium text-foreground">{c.title}</div>
              <div className="t-small t-muted leading-snug">{c.detail}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
