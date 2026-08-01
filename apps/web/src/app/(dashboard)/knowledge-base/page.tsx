import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Knowledge Base',
  description: 'Manage the AI agent knowledge base.',
};

export default function KnowledgeBasePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Knowledge Base
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Train your AI agent with documents, FAQs, and product info.
        </p>
      </div>
      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          📚 Knowledge Base Editor — Coming soon
        </p>
      </div>
    </div>
  );
}
