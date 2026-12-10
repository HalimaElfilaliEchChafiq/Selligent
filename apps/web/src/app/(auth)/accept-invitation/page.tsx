'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Eye, EyeOff, ArrowLeft, CheckCircle } from 'lucide-react';

import { resetPasswordSchema, type ResetPasswordFormData } from '@/lib/validators';
import { apiClient, type ApiError } from '@/lib/api-client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

/**
 * Landing page of the invitation email: the invited user chooses a password,
 * which activates the account (POST /users/accept-invitation).
 */
function AcceptInvitationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '', token },
  });

  async function onSubmit(data: ResetPasswordFormData) {
    setServerError(null);
    try {
      await apiClient.post('/users/accept-invitation', {
        token: data.token,
        password: data.password,
      });
      setAccepted(true);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.statusCode === 401) {
        setServerError(
          'This invitation link is invalid or has expired. Ask your administrator for a new one.',
        );
      } else {
        setServerError(apiErr.message || 'Something went wrong. Please try again.');
      }
    }
  }

  if (!token) {
    return (
      <div className="text-center">
        <h1 className="text-2xl font-bold mb-2" style={{ color: 'var(--color-text)' }}>
          Invalid invitation link
        </h1>
        <p className="text-sm mb-6" style={{ color: 'var(--color-text-muted)' }}>
          This invitation link is missing or invalid. Ask your administrator to invite you again.
        </p>
        <Link
          href="/login"
          className="text-sm font-medium"
          style={{ color: 'var(--color-primary)' }}
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  if (accepted) {
    return (
      <div className="text-center">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5"
          style={{ background: 'hsl(142 71% 45% / 0.1)', color: 'var(--color-success)' }}
        >
          <CheckCircle className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold mb-2" style={{ color: 'var(--color-text)' }}>
          Welcome aboard!
        </h1>
        <p className="text-sm mb-6" style={{ color: 'var(--color-text-muted)' }}>
          Your account is active. You can now sign in with your new password.
        </p>
        <Button onClick={() => router.push('/login')} size="lg" className="w-full">
          Sign in
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Accept your invitation
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Choose a password to activate your account.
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
        <input type="hidden" {...register('token')} />

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          placeholder="Min. 8 characters"
          autoComplete="new-password"
          leftIcon={<Lock className="w-4 h-4" />}
          rightIcon={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="p-0 bg-transparent border-none cursor-pointer"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
          error={errors.password?.message}
          hint="Must contain uppercase, lowercase, digit, and special character"
          {...register('password')}
        />

        <Input
          label="Confirm password"
          type={showPassword ? 'text' : 'password'}
          placeholder="••••••••"
          autoComplete="new-password"
          leftIcon={<Lock className="w-4 h-4" />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
          id="accept-invitation-submit"
        >
          Activate my account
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

export default function AcceptInvitationPage() {
  return (
    <Suspense
      fallback={
        <div className="text-center p-8" style={{ color: 'var(--color-text-muted)' }}>
          Loading...
        </div>
      }
    >
      <AcceptInvitationForm />
    </Suspense>
  );
}
