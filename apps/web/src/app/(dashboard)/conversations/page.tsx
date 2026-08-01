import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Conversations',
  description: 'View and manage AI-powered sales conversations.',
};

export default function ConversationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
          Conversations
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-muted)' }}>
          AI-powered conversations with your prospects.
        </p>
      </div>
      <div
        className="rounded-xl border-2 border-dashed p-12 text-center"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>
          💬 Conversation list + Chat window — Coming soon
        </p>
      </div>
    </div>
  );
}
