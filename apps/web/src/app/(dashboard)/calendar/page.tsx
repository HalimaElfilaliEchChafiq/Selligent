import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Calendar',
  description: 'Schedule and manage sales activities.',
};

export default function CalendarPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Calendar
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Manage your schedule and upcoming sales activities.
        </p>
      </div>
      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          📅 Calendar View — Coming soon
        </p>
      </div>
    </div>
  );
}
