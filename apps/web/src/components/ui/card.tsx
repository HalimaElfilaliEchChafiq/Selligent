import { type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// ─── Card Root ────────────────────────────────────────────────────────────────
interface CardProps extends HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
}

function Card({ className, hoverable, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]',
        'shadow-[var(--shadow-sm)]',
        hoverable && [
          'transition-all duration-200',
          'hover:shadow-[var(--shadow-md)] hover:-translate-y-0.5',
          'cursor-pointer',
        ],
        className,
      )}
      {...props}
    />
  );
}

// ─── Card Header ──────────────────────────────────────────────────────────────
interface CardHeaderProps extends HTMLAttributes<HTMLDivElement> {
  action?: ReactNode;
}

function CardHeader({ className, children, action, ...props }: CardHeaderProps) {
  return (
    <div className={cn('flex items-start justify-between gap-4 p-6 pb-0', className)} {...props}>
      <div className="flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

// ─── Card Title ───────────────────────────────────────────────────────────────
function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('font-semibold text-[var(--color-text)] leading-tight', className)}
      {...props}
    />
  );
}

// ─── Card Description ─────────────────────────────────────────────────────────
function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mt-1 text-sm text-[var(--color-text-muted)]', className)} {...props} />;
}

// ─── Card Content ─────────────────────────────────────────────────────────────
function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6', className)} {...props} />;
}

// ─── Card Footer ─────────────────────────────────────────────────────────────
function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 p-6 pt-0 border-t border-[var(--color-border)] mt-6',
        className,
      )}
      {...props}
    />
  );
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter };
