// Swift wordmark — a lightning-bolt mark in Electric Royal + the wordmark.
// The bolt reads on-brand for speed: groceries in seconds, not minutes.
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  /** Hide the wordmark, show only the mark (e.g. tight spaces). */
  markOnly?: boolean;
  size?: number;
}

export function Logo({ className, markOnly = false, size = 28 }: LogoProps) {
  return (
    <span className={cn('flex items-center gap-3', className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden
        className="shrink-0"
      >
        <rect width="28" height="28" rx="8" fill="#2563EB" />
        {/* lightning bolt — speed */}
        <path
          d="M16 3.5 L8 16 h4.2 L12 24.5 L20 12 h-4.2 z"
          fill="#FFFFFF"
        />
      </svg>
      {!markOnly && (
        <span className="text-[20px] font-bold leading-none tracking-tight text-foreground">
          Swift
        </span>
      )}
    </span>
  );
}
