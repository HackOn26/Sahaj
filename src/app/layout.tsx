import type { Metadata } from 'next';
import Link from 'next/link';
import { Nav } from '@/components/Nav';
import { UserSwitcher } from '@/components/UserSwitcher';
import { Logo } from '@/components/Logo';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sahaj — effortless groceries',
  description: 'Push shopping for quick commerce — draft baskets that build themselves.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-md">
          <div className="mx-auto grid h-14 max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-3 px-4 sm:px-6">
            {/* Wordmark */}
            <Link
              href="/"
              className="flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              aria-label="Sahaj home"
            >
              <Logo />
            </Link>

            {/* Center nav — fills the middle column, links self-centered */}
            <div className="hidden min-w-0 md:block">
              <Nav centered />
            </div>

            {/* Right — household switcher */}
            <div className="flex shrink-0 items-center justify-end gap-3">
              <UserSwitcher />
            </div>
          </div>

          {/* Mobile nav row — horizontally scrollable, no overflow at 360px */}
          <div className="border-t border-border px-2 py-1 md:hidden">
            <Nav />
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
