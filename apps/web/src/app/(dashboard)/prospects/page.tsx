import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Prospects',
  description: 'Manage and engage your sales prospects.',
};

export default function ProspectsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
            Prospects
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
            Manage leads and contacts in your pipeline.
          </p>
        </div>
      </div>
      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          👥 Prospects DataTable — Coming soon
        </p>
      </div>
    </div>
  );
}
