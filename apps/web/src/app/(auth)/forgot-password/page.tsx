import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Forgot Password',
  description: 'Reset your Selligent password.',
};

export default function ForgotPasswordPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Forgot your password?
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Enter your email and we&apos;ll send you a reset link.
        </p>
      </div>

      <div
        className="rounded-xl border-2 border-dashed p-8 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          📧 Forgot Password Form — Coming soon
        </p>
      </div>
    </div>
  );
}
