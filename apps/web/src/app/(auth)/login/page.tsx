import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your Selligent account.',
};

export default function LoginPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Welcome back
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Sign in to your Selligent account to continue.
        </p>
      </div>

      {/* Login form will be implemented here */}
      <div
        className="rounded-xl border-2 border-dashed p-8 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          🔐 Login Form — Coming soon
        </p>
        <p className="mt-1 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Email + Password fields with React Hook Form + Zod
        </p>
      </div>
    </div>
  );
}
