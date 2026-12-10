import { type HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default:
          'bg-[var(--color-surface-2)] text-[var(--color-text)] border border-[var(--color-border)]',
        primary:
          'bg-[hsl(var(--primary)/0.12)] text-[var(--color-primary)] border border-[hsl(var(--primary)/0.2)]',
        success:
          'bg-[hsl(var(--success)/0.12)] text-[var(--color-success)] border border-[hsl(var(--success)/0.2)]',
        warning:
          'bg-[hsl(var(--warning)/0.12)] text-[var(--color-warning)] border border-[hsl(var(--warning)/0.2)]',
        error:
          'bg-[hsl(var(--error)/0.12)] text-[var(--color-error)] border border-[hsl(var(--error)/0.2)]',
        info: 'bg-[hsl(220_90%_60%/0.12)] text-[hsl(220,90%,50%)] border border-[hsl(220_90%_60%/0.2)]',
        outline:
          'border border-[var(--color-border)] text-[var(--color-text-muted)] bg-transparent',
        // Muted, neutral badge (used by several pages for secondary statuses)
        secondary:
          'bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border border-[var(--color-border)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

function Badge({ className, variant, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
