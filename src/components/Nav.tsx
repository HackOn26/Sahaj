'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const LINKS = [
  { href: '/', label: 'Basket' },
  { href: '/intent', label: 'Intent' },
  { href: '/browse', label: 'Browse' },
  { href: '/recipes', label: 'Recipes' },
  { href: '/pantry', label: 'Pantry' },
  { href: '/insights', label: 'Insights' },
  { href: '/ghar', label: 'Ghar' },
  { href: '/ops', label: 'Ops' },
  { href: '/settings', label: 'Settings' },
] as const;

interface NavProps {
  /** Center the links within the available row (desktop top bar). */
  centered?: boolean;
}

export function Nav({ centered = false }: NavProps) {
  const pathname = usePathname();
  return (
    <nav
      className={cn(
        'flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        centered ? 'justify-center' : 'justify-start',
      )}
      aria-label="Primary"
    >
      {LINKS.map((link) => {
        const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative shrink-0 border-b-4 px-3.5 py-2.5 text-[13px] font-bold uppercase tracking-normal transition-all duration-150 whitespace-nowrap',
              active
                ? 'border-black bg-black text-white'
                : 'border-transparent text-[#7A7A7A] hover:border-[#FF3000] hover:text-black',
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
