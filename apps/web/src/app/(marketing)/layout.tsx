import type { ReactNode } from 'react';
import Link from 'next/link';
import { Zap } from 'lucide-react';

interface MarketingLayoutProps {
  children: ReactNode;
}

export default function MarketingLayout({ children }: MarketingLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--color-background)' }}>
      {/* Navbar */}
      <header
        className="sticky top-0 z-50 flex items-center justify-between px-6 lg:px-12 h-16 border-b backdrop-blur-md"
        style={{
          background: 'hsl(from var(--color-surface) h s l / 0.85)',
          borderColor: 'var(--color-border)',
        }}
      >
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{
              background: 'linear-gradient(135deg, hsl(258 90% 66%), hsl(258 90% 50%))',
            }}
          >
            <Zap className="w-4 h-4 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight" style={{ color: 'var(--color-text)' }}>
            Selligent
          </span>
        </Link>

        {/* Nav links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Marketing navigation">
          {['Features', 'Pricing', 'About', 'Blog'].map((item) => (
            <Link
              key={item}
              href={`/${item.toLowerCase()}`}
              className="text-sm font-medium transition-colors"
              style={{ color: 'var(--color-text-muted)' }}
            >
              {item}
            </Link>
          ))}
        </nav>

        {/* CTA */}
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="text-sm font-medium"
            style={{ color: 'var(--color-text-muted)' }}
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center justify-center px-4 h-9 rounded-lg text-sm font-medium text-white transition-all"
            style={{ background: 'var(--color-primary)' }}
          >
            Get started free
          </Link>
        </div>
      </header>

      {/* Page content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer
        className="border-t py-10 px-6 lg:px-12"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div
              className="w-6 h-6 rounded-lg flex items-center justify-center"
              style={{ background: 'var(--color-primary)' }}
            >
              <Zap className="w-3 h-3 text-white" />
            </div>
            <span className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
              Selligent
            </span>
          </div>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            © {new Date().getFullYear()} Selligent. All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            {['Privacy', 'Terms', 'Security'].map((item) => (
              <Link
                key={item}
                href={`/${item.toLowerCase()}`}
                className="text-xs transition-colors"
                style={{ color: 'var(--color-text-muted)' }}
              >
                {item}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
