import type { Metadata } from 'next';
import { Users, Building2, BarChart3, Shield } from 'lucide-react';

export const metadata: Metadata = {
  title: 'SaaS Admin Dashboard',
  description: 'Selligent platform administration dashboard.',
};

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Platform Overview
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Global metrics across all tenants and users.
        </p>
      </div>

      {/* Stat grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: 'Total Tenants', value: '—', icon: Building2 },
          { label: 'Total Users', value: '—', icon: Users },
          { label: 'MRR', value: '—', icon: BarChart3 },
          { label: 'Incidents', value: '—', icon: Shield },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border p-6"
            style={{
              background: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
                {label}
              </p>
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: 'hsl(258 90% 66% / 0.1)', color: 'var(--color-primary)' }}
              >
                <Icon className="w-4 h-4" />
              </div>
            </div>
            <p className="text-3xl font-bold" style={{ color: 'var(--color-text)' }}>
              {value}
            </p>
          </div>
        ))}
      </div>

      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          🛡 Tenant management, billing, feature flags — Coming soon
        </p>
      </div>
    </div>
  );
}
