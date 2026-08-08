'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react';

import { loginSchema, type LoginFormData } from '@/lib/validators';
import { apiClient, type ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth.store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((s) => s.login);
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  async function onSubmit(data: LoginFormData) {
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
      }>('/auth/login', {
        email: data.email,
        password: data.password,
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
      if (apiErr.statusCode === 401) {
        setServerError('Invalid email or password. Please try again.');
      } else if (apiErr.statusCode === 403) {
        setServerError(
          'Account locked — too many failed attempts. Please try again in 15 minutes.',
        );
      } else {
        setServerError(apiErr.message || 'Something went wrong. Please try again.');
      }
    }
  }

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

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          placeholder="••••••••"
          autoComplete="current-password"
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
          {...register('password')}
        />

        <div className="flex items-center justify-between">
          <label
            className="flex items-center gap-2 text-sm cursor-pointer"
            style={{ color: 'var(--color-text-muted)' }}
          >
            <input type="checkbox" className="rounded" {...register('rememberMe')} />
            Remember me
          </label>
          <Link
            href="/forgot-password"
            className="text-sm font-medium transition-colors hover:opacity-80"
            style={{ color: 'var(--color-primary)' }}
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={isSubmitting}
          id="login-submit"
        >
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
        Don&apos;t have an account?{' '}
        <Link
          href="/register"
          className="font-medium transition-colors hover:opacity-80"
          style={{ color: 'var(--color-primary)' }}
        >
          Create one for free
        </Link>
      </p>
    </div>
  );
}
