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
      <body style={{ margin: 0, padding: 0, minHeight: '100vh', background: '#EAEDED' }}>
        <header style={{
          background: '#131921',
          padding: '0 20px',
          height: '56px',
          display: 'flex',
          alignItems: 'center',
          gap: '24px',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          width: '100%',
        }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              color: '#FF9900',
              fontSize: '18px',
              fontWeight: '700',
              letterSpacing: '-0.02em',
            }}>
              amazon
            </span>
            <span style={{
              color: '#FFFFFF',
              fontSize: '11px',
              fontWeight: '500',
              opacity: 0.7,
              marginTop: '2px',
            }}>
              now
            </span>
          </div>

          {/* Nav tabs */}
          <div style={{ marginLeft: '8px' }}>
            <Nav />
          </div>

          {/* Right: household pill */}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
            <span style={{
              background: 'rgba(255,255,255,0.1)',
              color: 'rgba(255,255,255,0.8)',
              border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: '20px',
              padding: '3px 10px',
              fontSize: '12px',
            }}>
              3 members · vegetarian · 🚫 peanut
            </span>
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
