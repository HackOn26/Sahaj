import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sahaj',
  description: 'Push shopping for quick commerce — draft baskets that build themselves.',
};

const NAV_LINKS = [
  { href: '/', label: 'Basket' },
  { href: '/intent', label: 'Intent' },
  { href: '/settings', label: 'Settings' },
  { href: '/ghar', label: 'Ghar' },
  { href: '/ops', label: 'Ops' },
] as const;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <div className="mx-auto flex min-h-screen max-w-md flex-col border-x border-stone-200 bg-white">
          <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/90 px-4 py-3 backdrop-blur">
            <div className="flex items-center justify-between">
              <Link href="/" className="text-lg font-bold tracking-tight text-emerald-700">
                Sahaj
              </Link>
              <span className="text-xs text-stone-400">prototype · mock mode</span>
            </div>
            <nav className="mt-2 flex gap-1 text-sm">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-full px-3 py-1 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </header>
          <main className="flex-1 px-4 py-4">{children}</main>
        </div>
      </body>
    </html>
  );
}
