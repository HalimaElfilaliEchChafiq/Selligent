'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabList, Tab, TabPanel } from '@/components/ui/tabs';
import { LayoutDashboard, Clock, StickyNote } from 'lucide-react';
import { useProspect, useDeleteProspect } from '../hooks/use-prospects';
import { ProspectHeader } from './components/prospect-header';
import { ProspectOverview } from './components/prospect-overview';
import { ProspectTimeline } from './components/prospect-timeline';
import { ProspectNotes } from './components/prospect-notes';
import { CreateProspectDialog } from '../components/create-prospect-dialog';
import { AssignDialog } from '../components/assign-dialog';
import { anonymizeProspect } from '../api';

export default function ProspectDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const { data, isLoading, isError } = useProspect(id);
  const deleteMutation = useDeleteProspect();

  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);

  const handleDelete = async () => {
    if (window.confirm('Are you sure you want to delete this prospect? This cannot be undone.')) {
      await deleteMutation.mutateAsync(id);
      router.push('/prospects');
    }
  };

  const handleAnonymize = async () => {
    if (
      window.confirm('GDPR Anonymization: This will permanently hash all personal data. Continue?')
    ) {
      await anonymizeProspect(id);
      router.refresh();
    }
  };

  // ── Loading State ──
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <div className="flex items-start gap-5">
            <Skeleton className="w-16 h-16 rounded-full" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-72" />
              <Skeleton className="h-4 w-36" />
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <Skeleton className="h-8 w-64 mb-6" />
          <div className="grid grid-cols-2 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Error State ──
  if (isError || !data) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-12 text-center">
        <p className="text-lg font-medium text-[var(--color-text)]">Prospect not found</p>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
          The prospect you&apos;re looking for doesn&apos;t exist or has been deleted.
        </p>
        <button
          onClick={() => router.push('/prospects')}
          className="mt-4 text-sm text-[var(--color-primary)] hover:underline"
        >
          ← Back to Prospects
        </button>
      </div>
    );
  }

  const { prospect, timeline } = data;

  // Extract notes from timeline for the notes tab
  const notes = timeline
    .filter((e) => e.type === 'note')
    .map((e) => ({
      id: e.id,
      prospectId: prospect.id,
      content: e.description ?? e.title,
      createdById: (e.metadata?.userId as string) ?? 'unknown',
      tenantId: prospect.tenantId,
      createdAt: e.date,
      updatedAt: e.date,
    }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <ProspectHeader
        prospect={prospect}
        onEdit={() => setEditOpen(true)}
        onDelete={handleDelete}
        onAssign={() => setAssignOpen(true)}
        onAnonymize={handleAnonymize}
      />

      {/* Tabs */}
      <Tabs defaultTab="overview">
        <TabList>
          <Tab value="overview" icon={<LayoutDashboard className="w-4 h-4" />}>
            Overview
          </Tab>
          <Tab value="timeline" icon={<Clock className="w-4 h-4" />}>
            Timeline
            {timeline.length > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--color-surface-2)] text-xs font-medium text-[var(--color-text-muted)]">
                {timeline.length}
              </span>
            )}
          </Tab>
          <Tab value="notes" icon={<StickyNote className="w-4 h-4" />}>
            Notes
            {notes.length > 0 && (
              <span className="ml-1.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-[var(--color-surface-2)] text-xs font-medium text-[var(--color-text-muted)]">
                {notes.length}
              </span>
            )}
          </Tab>
        </TabList>

        <TabPanel value="overview">
          <ProspectOverview prospect={prospect} />
        </TabPanel>

        <TabPanel value="timeline">
          <ProspectTimeline events={timeline} />
        </TabPanel>

        <TabPanel value="notes">
          <ProspectNotes prospectId={prospect.id} notes={notes} />
        </TabPanel>
      </Tabs>

      {/* Dialogs */}
      <CreateProspectDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editProspect={prospect}
      />
      <AssignDialog
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        prospectId={prospect.id}
        prospectName={prospect.name}
      />
    </div>
  );
}
