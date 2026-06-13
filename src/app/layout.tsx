import type { Metadata } from 'next';
import { Nav } from '@/components/Nav';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sahaj',
  description: 'Push shopping for quick commerce — draft baskets that build themselves.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <div className="mx-auto flex min-h-screen max-w-md flex-col border-x border-border bg-background">
          <header className="sticky top-0 z-10 border-b border-border bg-background/95 px-5 pt-4 backdrop-blur-sm">
            <div className="flex items-baseline justify-between">
              <span className="text-base font-semibold tracking-tight">Sahaj</span>
              <span className="text-[11px] text-muted-foreground">push shopping · mock</span>
            </div>
            <div className="mt-3 border-b border-border">
              <Nav />
            </div>
          </header>
          <main className="flex-1 px-5 py-6">{children}</main>
        </div>
      </body>
    </html>
  );
}
