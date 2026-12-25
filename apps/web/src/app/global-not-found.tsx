import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
};

// Addresses that match no route skip every layout. Next.js attaches this page's
// stylesheets and fonts to every route, clinic sites too, so it imports none.
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body
        style={{
          display: 'grid',
          placeItems: 'center',
          minHeight: '100dvh',
          margin: 0,
          background: '#f6f7f9',
          color: '#0f172a',
          font: '16px/1.5 system-ui, sans-serif',
        }}
      >
        <main style={{ padding: 24, textAlign: 'center' }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>Page not found</h1>
          <p>Check the address or return to your workspace.</p>
          {/* Sign-in sends each user to their own workspace. */}
          <Link
            href="/login"
            style={{
              display: 'inline-block',
              padding: '12px 20px',
              borderRadius: 8,
              background: '#4f46e5',
              color: '#fff',
              textDecoration: 'none',
            }}
          >
            Go to your workspace
          </Link>
        </main>
      </body>
    </html>
  );
}
