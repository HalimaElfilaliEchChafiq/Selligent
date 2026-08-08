'use client';

import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Edit,
  Trash2,
  UserCheck,
  ShieldAlert,
  Mail,
  Phone,
  Building,
  MapPin,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { AiScoreBar } from '../../components/ai-score-bar';
import { StatusBadge } from '../../components/status-badge';
import { SourceBadge } from '../../components/source-badge';
import type { Prospect } from '../../types';

interface ProspectHeaderProps {
  prospect: Prospect;
  onEdit: () => void;
  onDelete: () => void;
  onAssign: () => void;
  onAnonymize: () => void;
}

export function ProspectHeader({
  prospect,
  onEdit,
  onDelete,
  onAssign,
  onAnonymize,
}: ProspectHeaderProps) {
  const router = useRouter();

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
      {/* Back + Actions */}
      <div className="flex items-center justify-between mb-6">
        <Button variant="ghost" size="sm" onClick={() => router.push('/prospects')}>
          <ArrowLeft className="w-4 h-4" />
          Back to Prospects
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onAssign}>
            <UserCheck className="w-4 h-4" />
            Assign
          </Button>
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Edit className="w-4 h-4" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onAnonymize}
            className="text-[var(--color-warning)]"
          >
            <ShieldAlert className="w-4 h-4" />
            Anonymize
          </Button>
          <Button variant="destructive" size="sm" onClick={onDelete}>
            <Trash2 className="w-4 h-4" />
            Delete
          </Button>
        </div>
      </div>

      {/* Prospect Info */}
      <div className="flex items-start gap-5">
        <Avatar name={prospect.name} size="xl" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-[var(--color-text)]">{prospect.name}</h1>
            <StatusBadge status={prospect.status} />
            <SourceBadge source={prospect.source} />
          </div>

          {/* Quick info row */}
          <div className="flex items-center gap-4 mt-2 flex-wrap text-sm text-[var(--color-text-muted)]">
            {prospect.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                {prospect.email}
              </span>
            )}
            {prospect.phone && (
              <span className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                {prospect.phone}
              </span>
            )}
            {prospect.company && (
              <span className="flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5" />
                {prospect.company}
              </span>
            )}
            {(prospect.city || prospect.country) && (
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                {[prospect.city, prospect.country].filter(Boolean).join(', ')}
              </span>
            )}
          </div>

          {/* AI Score */}
          <div className="mt-4 max-w-xs">
            <p className="text-xs font-medium text-[var(--color-text-muted)] mb-1">AI Score</p>
            <AiScoreBar score={prospect.aiScore} />
          </div>
        </div>
      </div>
    </div>
  );
}
