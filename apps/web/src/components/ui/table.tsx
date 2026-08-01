import { type HTMLAttributes, type TdHTMLAttributes, type ThHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

// ─── Table Root ───────────────────────────────────────────────────────────────

function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-auto rounded-xl border border-[var(--color-border)]">
      <table
        className={cn('w-full caption-bottom text-sm border-collapse', className)}
        {...props}
      />
    </div>
  );
}

// ─── Head ─────────────────────────────────────────────────────────────────────

function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        'bg-[var(--color-surface-2)] border-b border-[var(--color-border)]',
        '[&_tr]:border-0',
        className,
      )}
      {...props}
    />
  );
}

// ─── Body ─────────────────────────────────────────────────────────────────────

function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

// ─── Footer ───────────────────────────────────────────────────────────────────

function TableFooter({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <tfoot
      className={cn(
        'bg-[var(--color-surface-2)] border-t border-[var(--color-border)]',
        'font-medium text-[var(--color-text-muted)]',
        className,
      )}
      {...props}
    />
  );
}

// ─── Row ─────────────────────────────────────────────────────────────────────

function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        'border-b border-[var(--color-border)]',
        'transition-colors duration-150',
        'hover:bg-[var(--color-surface-2)]',
        'data-[selected=true]:bg-[hsl(var(--primary)/0.08)]',
        className,
      )}
      {...props}
    />
  );
}

// ─── Head Cell ───────────────────────────────────────────────────────────────

function TableHead({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        'h-11 px-4 text-left align-middle',
        'text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider',
        'whitespace-nowrap',
        '[&:has([role=checkbox])]:pr-0',
        className,
      )}
      {...props}
    />
  );
}

// ─── Data Cell ────────────────────────────────────────────────────────────────

function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'px-4 py-3 align-middle text-[var(--color-text)]',
        '[&:has([role=checkbox])]:pr-0',
        className,
      )}
      {...props}
    />
  );
}

// ─── Caption ─────────────────────────────────────────────────────────────────

function TableCaption({ className, ...props }: HTMLAttributes<HTMLTableCaptionElement>) {
  return (
    <caption className={cn('mt-4 text-sm text-[var(--color-text-muted)]', className)} {...props} />
  );
}

export { Table, TableHeader, TableBody, TableFooter, TableRow, TableHead, TableCell, TableCaption };
