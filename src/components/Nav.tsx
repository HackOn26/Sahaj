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
    <nav style={{ display: 'flex', gap: '4px' }}>
      {LINKS.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            style={{
              background: active ? 'rgba(255,255,255,0.12)' : 'transparent',
              color: active ? '#FFFFFF' : 'rgba(255,255,255,0.65)',
              border: active ? '1px solid rgba(255,255,255,0.2)' : '1px solid transparent',
              borderRadius: '4px',
              padding: '5px 12px',
              fontSize: '13px',
              fontWeight: active ? '500' : '400',
              cursor: 'pointer',
              transition: 'all 0.15s',
              textDecoration: 'none',
            }}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
