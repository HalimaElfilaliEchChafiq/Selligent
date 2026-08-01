import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Integrations',
  description: 'Connect third-party services to Selligent.',
};

export default function IntegrationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Integrations
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Connect CRMs, email providers, calendars, and more.
        </p>
      </div>
      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          🔌 Integration Marketplace — Coming soon
        </p>
      </div>
    </div>
  );
}
