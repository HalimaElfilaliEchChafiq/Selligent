'use client';

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Send, StickyNote } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar } from '@/components/ui/avatar';
import { useAddNote } from '../../hooks/use-prospects';
import type { ProspectNote } from '../../types';

interface ProspectNotesProps {
  prospectId: string;
  notes: ProspectNote[];
}

export function ProspectNotes({ prospectId, notes }: ProspectNotesProps) {
  const [content, setContent] = useState('');
  const addNoteMutation = useAddNote();

  const handleSubmit = async () => {
    if (!content.trim()) return;
    await addNoteMutation.mutateAsync({ prospectId, content: content.trim() });
    setContent('');
  };

  return (
    <div className="space-y-6">
      {/* Add Note */}
      <Card>
        <CardHeader>
          <CardTitle>Add a Note</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <Textarea
              placeholder="Write a note about this prospect…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="min-h-[100px]"
            />
            <div className="flex justify-end">
              <Button
                onClick={handleSubmit}
                disabled={!content.trim()}
                isLoading={addNoteMutation.isPending}
                size="sm"
              >
                <Send className="w-4 h-4" />
                Add Note
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notes List */}
      {notes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <StickyNote className="w-10 h-10 mx-auto text-[var(--color-text-muted)] mb-3" />
            <p className="text-sm text-[var(--color-text-muted)]">No notes yet. Add one above.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <Card key={note.id}>
              <CardContent className="pt-4">
                <div className="flex items-start gap-3">
                  <Avatar name={note.createdById} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-xs font-medium text-[var(--color-text-muted)]">
                        {note.createdById.slice(0, 8)}…
                      </p>
                      <time
                        className="text-xs text-[var(--color-text-muted)]"
                        dateTime={note.createdAt}
                      >
                        {formatDistanceToNow(new Date(note.createdAt), { addSuffix: true })}
                      </time>
                    </div>
                    <p className="text-sm text-[var(--color-text)] whitespace-pre-wrap">
                      {note.content}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
