'use client';

import { formatDistanceToNow, format } from 'date-fns';
import { MessageSquare, FileText, Calendar, StickyNote, Activity } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { TimelineEvent } from '../../types';
import type { ReactNode } from 'react';

const ICON_MAP: Record<TimelineEvent['type'], ReactNode> = {
  conversation: <MessageSquare className="w-4 h-4" />,
  quote: <FileText className="w-4 h-4" />,
  appointment: <Calendar className="w-4 h-4" />,
  note: <StickyNote className="w-4 h-4" />,
  activity: <Activity className="w-4 h-4" />,
};

const COLOR_MAP: Record<TimelineEvent['type'], string> = {
  conversation: 'bg-[hsl(220_90%_60%/0.12)] text-[hsl(220,90%,50%)]',
  quote: 'bg-[hsl(var(--success)/0.12)] text-[var(--color-success)]',
  appointment: 'bg-[hsl(var(--warning)/0.12)] text-[var(--color-warning)]',
  note: 'bg-[hsl(var(--primary)/0.12)] text-[var(--color-primary)]',
  activity: 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)]',
};

interface ProspectTimelineProps {
  events: TimelineEvent[];
}

export function ProspectTimeline({ events }: ProspectTimelineProps) {
  if (events.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Activity className="w-10 h-10 mx-auto text-[var(--color-text-muted)] mb-3" />
          <p className="text-sm text-[var(--color-text-muted)]">
            No timeline events yet. Interactions will appear here.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity Timeline</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-5 top-0 bottom-0 w-px bg-[var(--color-border)]" />

          <div className="space-y-0">
            {events.map((event, i) => (
              <div key={event.id} className="relative flex gap-4 pb-6 last:pb-0">
                {/* Icon node */}
                <div
                  className={cn(
                    'relative z-10 flex items-center justify-center w-10 h-10 rounded-full shrink-0',
                    COLOR_MAP[event.type] ?? COLOR_MAP.activity,
                  )}
                >
                  {ICON_MAP[event.type] ?? ICON_MAP.activity}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pt-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-[var(--color-text)]">{event.title}</p>
                    <time
                      className="text-xs text-[var(--color-text-muted)] shrink-0"
                      dateTime={event.date}
                      title={format(new Date(event.date), 'PPPpp')}
                    >
                      {formatDistanceToNow(new Date(event.date), { addSuffix: true })}
                    </time>
                  </div>
                  {event.description && (
                    <p className="mt-1 text-sm text-[var(--color-text-muted)] line-clamp-2">
                      {event.description}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
