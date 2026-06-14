import type { Metadata } from 'next';
import Link from 'next/link';
import { Nav } from '@/components/Nav';
import { UserSwitcher } from '@/components/UserSwitcher';
import { Logo } from '@/components/Logo';
import './globals.css';

export const metadata: Metadata = {
  title: 'Swift — groceries in seconds',
  description: 'Push shopping for quick commerce — draft baskets that build themselves.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-50 border-b border-border bg-white/95 backdrop-blur-md">
          <div className="mx-auto grid h-16 max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-6 px-4 sm:px-6">
            {/* Wordmark */}
            <Link
              href="/"
              className="flex shrink-0 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
              aria-label="Swift home"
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
          <div className="border-t border-border px-2 py-2 md:hidden">
            <Nav />
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
