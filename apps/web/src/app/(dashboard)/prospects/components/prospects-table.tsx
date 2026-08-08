'use client';

import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';
import { MoreHorizontal, Trash2, UserCheck, Eye } from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { AiScoreBar } from './ai-score-bar';
import { StatusBadge } from './status-badge';
import { SourceBadge } from './source-badge';
import type { Prospect, PaginationMeta } from '../types';

interface ProspectsTableProps {
  data: Prospect[];
  meta: PaginationMeta | undefined;
  isLoading: boolean;
  page: number;
  onPageChange: (page: number) => void;
  onDelete?: (id: string) => void;
  onAssign?: (prospect: Prospect) => void;
}

export function ProspectsTable({
  data,
  meta,
  isLoading,
  page,
  onPageChange,
  onDelete,
  onAssign,
}: ProspectsTableProps) {
  const router = useRouter();

  const handleRowClick = (prospect: Prospect) => {
    router.push(`/prospects/${prospect.id}`);
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Table>
          <TableHeader>
            <TableRow>
              {['Name', 'Company', 'Source', 'Status', 'AI Score', 'Created'].map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 10 }).map((_, i) => (
              <TableRow key={i}>
                {Array.from({ length: 7 }).map((_, j) => (
                  <TableCell key={j}>
                    <Skeleton className="h-4 w-full" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <Table>
        <TableHeader>
          <TableRow>
            {['Name', 'Company', 'Source', 'Status', 'AI Score', 'Created'].map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell colSpan={7} className="text-center py-16 text-[var(--color-text-muted)]">
              No prospects found. Create one to get started.
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
  }

  const totalPages = meta?.totalPages ?? 1;

  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Company</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>AI Score</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((prospect) => (
            <TableRow
              key={prospect.id}
              onClick={() => handleRowClick(prospect)}
              className="cursor-pointer"
            >
              {/* Name + Email */}
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar name={prospect.name} size="sm" />
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--color-text)] truncate">{prospect.name}</p>
                    {prospect.email && (
                      <p className="text-xs text-[var(--color-text-muted)] truncate">
                        {prospect.email}
                      </p>
                    )}
                  </div>
                </div>
              </TableCell>

              {/* Company */}
              <TableCell>
                <span className="text-sm text-[var(--color-text)]">{prospect.company ?? '—'}</span>
              </TableCell>

              {/* Source */}
              <TableCell>
                <SourceBadge source={prospect.source} />
              </TableCell>

              {/* Status */}
              <TableCell>
                <StatusBadge status={prospect.status} />
              </TableCell>

              {/* AI Score */}
              <TableCell>
                <AiScoreBar score={prospect.aiScore} className="max-w-[120px]" />
              </TableCell>

              {/* Created */}
              <TableCell>
                <span className="text-xs text-[var(--color-text-muted)]">
                  {formatDistanceToNow(new Date(prospect.createdAt), { addSuffix: true })}
                </span>
              </TableCell>

              {/* Actions */}
              <TableCell>
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleRowClick(prospect)}
                    aria-label="View prospect"
                  >
                    <Eye className="w-4 h-4" />
                  </Button>
                  {onAssign && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onAssign(prospect)}
                      aria-label="Assign prospect"
                    >
                      <UserCheck className="w-4 h-4" />
                    </Button>
                  )}
                  {onDelete && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => onDelete(prospect.id)}
                      aria-label="Delete prospect"
                      className="text-[var(--color-error)] hover:text-[var(--color-error)]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {/* Pagination */}
      {totalPages > 1 && meta && (
        <div className="flex items-center justify-between text-sm text-[var(--color-text-muted)]">
          <span>
            Showing {(page - 1) * meta.pageSize + 1}–
            {Math.min(page * meta.pageSize, meta.totalItems)} of {meta.totalItems} prospects
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onPageChange(page - 1)}
              disabled={!meta.hasPrevious}
            >
              Previous
            </Button>
            {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => {
              // Show pages around the current page
              let pageNum: number;
              if (totalPages <= 5) {
                pageNum = i + 1;
              } else if (page <= 3) {
                pageNum = i + 1;
              } else if (page >= totalPages - 2) {
                pageNum = totalPages - 4 + i;
              } else {
                pageNum = page - 2 + i;
              }
              return (
                <Button
                  key={pageNum}
                  variant={pageNum === page ? 'primary' : 'ghost'}
                  size="icon-sm"
                  onClick={() => onPageChange(pageNum)}
                  aria-label={`Page ${pageNum}`}
                  aria-current={pageNum === page ? 'page' : undefined}
                >
                  {pageNum}
                </Button>
              );
            })}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onPageChange(page + 1)}
              disabled={!meta.hasNext}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
