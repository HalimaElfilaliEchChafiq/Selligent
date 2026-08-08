'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, Lock, Eye, EyeOff, User, Building2 } from 'lucide-react';

import { registerSchema, type RegisterFormData } from '@/lib/validators';
import { apiClient, type ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function RegisterPage() {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
      companyName: '',
      acceptTerms: false as unknown as true,
    },
  });

  async function onSubmit(data: RegisterFormData) {
    setServerError(null);
    try {
      const res = await apiClient.post<{
        success: boolean;
        data: {
          accessToken: string;
          expiresIn: number;
          user: {
            id: string;
            email: string;
            firstName: string;
            lastName: string;
            role: string;
            tenantId: string;
          };
        };
      }>('/auth/register', {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        password: data.password,
        companyName: data.companyName,
      });

      const { accessToken, expiresIn, user } = res.data.data;

      login(
        {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          role: user.role as 'owner' | 'admin' | 'agent' | 'viewer',
          tenantId: user.tenantId,
        },
        {
          accessToken,
          refreshToken: '', // Refresh token is set via httpOnly cookie
          expiresAt: Date.now() + expiresIn * 1000,
        },
      );

      router.push('/dashboard');
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.statusCode === 409) {
        setServerError('This email is already registered. Try signing in instead.');
      } else if (apiErr.statusCode === 400) {
        setServerError(apiErr.message || 'Please check your input and try again.');
      } else {
        setServerError(apiErr.message || 'Something went wrong. Please try again.');
      }
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Create your account
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Start your 14-day free trial — no credit card required.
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
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="First name"
            placeholder="Alice"
            autoComplete="given-name"
            leftIcon={<User className="w-4 h-4" />}
            error={errors.firstName?.message}
            {...register('firstName')}
          />
          <Input
            label="Last name"
            placeholder="Smith"
            autoComplete="family-name"
            leftIcon={<User className="w-4 h-4" />}
            error={errors.lastName?.message}
            {...register('lastName')}
          />
        </div>

        <Input
          label="Work email"
          type="email"
          placeholder="alice@acme.com"
          autoComplete="email"
          leftIcon={<Mail className="w-4 h-4" />}
          error={errors.email?.message}
          {...register('email')}
        />

        <Input
          label="Company name"
          placeholder="Acme Corp"
          autoComplete="organization"
          leftIcon={<Building2 className="w-4 h-4" />}
          error={errors.companyName?.message}
          {...register('companyName')}
        />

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
              aria-label={showPassword ? 'Hide password' : 'Show password'}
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
          type={showConfirm ? 'text' : 'password'}
          placeholder="••••••••"
          autoComplete="new-password"
          leftIcon={<Lock className="w-4 h-4" />}
          rightIcon={
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="p-0 bg-transparent border-none cursor-pointer"
              tabIndex={-1}
              aria-label={showConfirm ? 'Hide password' : 'Show password'}
            >
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <label
          className="flex items-start gap-2 text-sm cursor-pointer"
          style={{ color: 'var(--color-text-muted)' }}
        >
          <input type="checkbox" className="mt-0.5 rounded" {...register('acceptTerms')} />
          <span>
            I agree to the{' '}
            <Link href="/terms" className="font-medium" style={{ color: 'var(--color-primary)' }}>
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="font-medium" style={{ color: 'var(--color-primary)' }}>
              Privacy Policy
            </Link>
          </span>
        </label>
        {errors.acceptTerms && (
          <p className="text-xs" style={{ color: 'var(--color-error)' }} role="alert">
            {errors.acceptTerms.message}
          </p>
        )}

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
          id="register-submit"
        >
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-medium transition-colors hover:opacity-80"
          style={{ color: 'var(--color-primary)' }}
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
