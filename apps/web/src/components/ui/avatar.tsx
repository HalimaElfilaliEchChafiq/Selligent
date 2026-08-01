import { type HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import { getInitials } from '@/lib/utils';

export interface AvatarProps extends HTMLAttributes<HTMLDivElement> {
  src?: string | null;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
}

const sizeMap = {
  xs: { wrapper: 'w-6 h-6 text-[10px]', indicator: 'w-2 h-2 border' },
  sm: { wrapper: 'w-8 h-8 text-xs', indicator: 'w-2.5 h-2.5 border' },
  md: { wrapper: 'w-10 h-10 text-sm', indicator: 'w-3 h-3 border-2' },
  lg: { wrapper: 'w-12 h-12 text-base', indicator: 'w-3.5 h-3.5 border-2' },
  xl: { wrapper: 'w-16 h-16 text-xl', indicator: 'w-4 h-4 border-2' },
};

function Avatar({ className, src, name, size = 'md', online, ...props }: AvatarProps) {
  const { wrapper, indicator } = sizeMap[size];
  const initials = name ? getInitials(name) : '?';

  return (
    <div className={cn('relative inline-flex shrink-0', className)} {...props}>
      <div
        className={cn(
          'rounded-full overflow-hidden flex items-center justify-center',
          'bg-gradient-to-br from-[var(--color-primary)] to-[hsl(var(--primary)/0.7)]',
          'font-medium text-white select-none ring-2 ring-[var(--color-border)]',
          wrapper,
        )}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={name ?? 'Avatar'} className="w-full h-full object-cover" />
        ) : (
          <span aria-label={name}>{initials}</span>
        )}
      </div>

      {online !== undefined && (
        <span
          className={cn(
            'absolute bottom-0 right-0 rounded-full',
            online ? 'bg-[var(--color-success)]' : 'bg-[var(--color-text-muted)]',
            'border-[var(--color-surface)]',
            indicator,
          )}
          aria-label={online ? 'Online' : 'Offline'}
        />
      )}
    </div>
  );
}

export { Avatar };
