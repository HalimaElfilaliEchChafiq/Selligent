import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Quotes',
  description: 'Create and manage sales quotes.',
};

export default function QuotesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Quotes
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Create, manage, and send quotes to prospects.
        </p>
      </div>
      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          📄 Quotes DataTable + Builder — Coming soon
        </p>
      </div>
    </div>
  );
}
