// Sahaj wordmark — a fresh-leaf mark in the brand green + the wordmark.
// "Sahaj" (सहज) = effortless / natural, so the leaf reads on-brand for groceries.
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  /** Hide the wordmark, show only the mark (e.g. tight spaces). */
  markOnly?: boolean;
  size?: number;
}

export function Logo({ className, markOnly = false, size = 28 }: LogoProps) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden
        className="shrink-0"
      >
        <rect width="28" height="28" rx="8" fill="var(--brand)" />
        {/* leaf */}
        <path
          d="M14 6.2c4.8 2.7 5.7 8.5 0 14.6-5.7-6.1-4.8-11.9 0-14.6Z"
          fill="#FFFFFF"
        />
        {/* vein */}
        <path
          d="M14 8.6v10"
          stroke="var(--brand)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>
      {!markOnly && (
        <span className="text-[18px] font-semibold leading-none tracking-tight text-foreground">
          Sahaj
        </span>
      )}
    </span>
  );
}
