import type { ReactNode } from 'react';
import { Zap } from 'lucide-react';

interface AuthLayoutProps {
  children: ReactNode;
}

export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-4"
      style={{
        background:
          'radial-gradient(ellipse at 50% 0%, hsl(258 90% 66% / 0.15) 0%, transparent 60%), var(--color-background)',
      }}
    >
      {/* Brand mark */}
      <div className="mb-8 flex flex-col items-center gap-3">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg"
          style={{
            background: 'linear-gradient(135deg, hsl(258 90% 66%), hsl(258 90% 50%))',
          }}
        >
          <Zap className="w-6 h-6 text-white" />
        </div>
        <span className="text-2xl font-bold tracking-tight" style={{ color: 'var(--color-text)' }}>
          Selligent
        </span>
      </div>

      {/* Card */}
      <div
        className="w-full max-w-md rounded-2xl border p-8 shadow-xl"
        style={{
          background: 'var(--color-surface)',
          borderColor: 'var(--color-border)',
          boxShadow: 'var(--shadow-xl)',
        }}
      >
        {children}
      </div>

      {/* Footer */}
      <p className="mt-8 text-xs" style={{ color: 'var(--color-text-muted)' }}>
        © {new Date().getFullYear()} Selligent. All rights reserved.
      </p>
    </div>
  );
}
