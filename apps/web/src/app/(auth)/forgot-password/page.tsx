'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, ArrowLeft, CheckCircle } from 'lucide-react';

import { forgotPasswordSchema, type ForgotPasswordFormData } from '@/lib/validators';
import { apiClient, type ApiError } from '@/lib/api-client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    getValues,
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(data: ForgotPasswordFormData) {
    setServerError(null);
    try {
      await apiClient.post('/auth/forgot-password', { email: data.email });
      setEmailSent(true);
    } catch (err) {
      // Always show success to prevent email enumeration
      // But if it's a network error, show that
      const apiErr = err as ApiError;
      if (apiErr.statusCode === 0) {
        setServerError('Unable to reach the server. Please check your connection.');
      } else {
        // Show success even on 404 to prevent email enumeration
        setEmailSent(true);
      }
    }
  }

  if (emailSent) {
    return (
      <div className="text-center">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5"
          style={{
            background: 'hsl(142 71% 45% / 0.1)',
            color: 'var(--color-success)',
          }}
        >
          <CheckCircle className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold mb-2" style={{ color: 'var(--color-text)' }}>
          Check your email
        </h1>
        <p className="text-sm mb-6" style={{ color: 'var(--color-text-muted)' }}>
          If an account exists for <strong>{getValues('email')}</strong>, we&apos;ve sent a password
          reset link. It may take a minute to arrive.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 text-sm font-medium transition-colors hover:opacity-80"
          style={{ color: 'var(--color-primary)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to sign in
        </Link>
      </div>
    );
  }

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

      {serverError && (
        <div
          className="mb-4 rounded-lg border px-4 py-3 text-sm"
          style={{
            background: 'hsl(0 84% 60% / 0.08)',
            borderColor: 'hsl(0 84% 60% / 0.3)',
            color: 'var(--color-error)',
          }}
          role="alert"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Email"
          type="email"
          placeholder="you@company.com"
          autoComplete="email"
          leftIcon={<Mail className="w-4 h-4" />}
          error={errors.email?.message}
          {...register('email')}
        />

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
          id="forgot-password-submit"
        >
          Send reset link
        </Button>
      </form>

      <p className="mt-6 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
        <Link
          href="/login"
          className="inline-flex items-center gap-1 font-medium transition-colors hover:opacity-80"
          style={{ color: 'var(--color-primary)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
