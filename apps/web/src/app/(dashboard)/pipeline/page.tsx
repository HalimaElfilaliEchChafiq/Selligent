import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Kanban, Loader2 } from 'lucide-react';
import { KanbanBoard } from '@/components/pipeline/kanban-board';

export const metadata: Metadata = {
  title: 'Pipeline — Selligent',
  description:
    'Drag-and-drop Kanban board for managing your sales pipeline. Move deals between stages, track values and probabilities, and close more revenue.',
};

function BoardSkeleton() {
  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {[...Array(5)].map((_, i) => (
        <div
          key={i}
          className="w-72 shrink-0 h-[520px] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-2)] animate-pulse"
        >
          <div className="p-4 border-b border-[var(--color-border)] space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[var(--color-border)]" />
              <div className="h-4 w-24 rounded bg-[var(--color-border)]" />
            </div>
            <div className="h-3 w-16 rounded bg-[var(--color-border)]" />
          </div>
          <div className="p-3 space-y-3">
            {[...Array(3)].map((_, j) => (
              <div
                key={j}
                className="h-28 rounded-xl bg-[var(--color-border)]"
                style={{ opacity: 1 - j * 0.2 }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PipelinePage() {
  return (
    <div className="flex flex-col h-full gap-6">
      {/* Page header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'hsl(var(--primary)/0.12)' }}
          >
            <Kanban className="w-5 h-5" style={{ color: 'var(--color-primary)' }} />
          </div>
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--color-text)' }}>
              Pipeline
            </h1>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              Drag deals between stages to move them through your pipeline.
            </p>
          </div>
        </div>
      </div>

      {/* Board — takes remaining height */}
      <div className="flex-1 min-h-0">
        <Suspense
          fallback={
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-[var(--color-text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-sm">Loading pipeline…</span>
              </div>
              <BoardSkeleton />
            </div>
          }
        >
          <KanbanBoard />
        </Suspense>
      </div>
    </div>
  );
}
