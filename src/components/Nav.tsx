'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/', label: 'Basket' },
  { href: '/intent', label: 'Intent' },
  { href: '/browse', label: 'Browse' },
  { href: '/settings', label: 'Settings' },
  { href: '/ghar', label: 'Ghar' },
  { href: '/ops', label: 'Ops' },
] as const;

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="-mb-px flex gap-5 text-sm">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              'border-b-2 pb-2 pt-1 transition-colors',
              active
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
