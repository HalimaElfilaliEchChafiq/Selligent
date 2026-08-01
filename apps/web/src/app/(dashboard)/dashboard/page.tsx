import type { Metadata } from 'next';
import { LayoutDashboard, Users, TrendingUp, MessageSquare } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Dashboard',
  description: 'Overview of your Selligent sales pipeline and AI agent activity.',
};

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Good morning! 👋
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Here&apos;s what&apos;s happening with your sales pipeline today.
        </p>
      </div>

      {/* Stat cards placeholder */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: 'Total Prospects', value: '—', icon: Users },
          { label: 'Active Conversations', value: '—', icon: MessageSquare },
          { label: 'Pipeline Value', value: '—', icon: TrendingUp },
          { label: 'Deals Closed', value: '—', icon: LayoutDashboard },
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
                style={{
                  background: 'hsl(258 90% 66% / 0.1)',
                  color: 'var(--color-primary)',
                }}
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

      {/* Content placeholder */}
      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          📊 Dashboard charts &amp; activity feed — Coming soon
        </p>
      </div>
    </div>
  );
}
