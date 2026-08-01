'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Home } from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Path → Label map ─────────────────────────────────────────────────────────

const LABELS: Record<string, string> = {
  '/': 'Home',
  '/dashboard': 'Overview',
  '/prospects': 'Prospects',
  '/conversations': 'Conversations',
  '/pipeline': 'Pipeline',
  '/calendar': 'Calendar',
  '/quotes': 'Quotes',
  '/products': 'Products',
  '/knowledge-base': 'Knowledge Base',
  '/analytics': 'Analytics',
  '/integrations': 'Integrations',
  '/settings': 'Settings',
  '/login': 'Login',
  '/register': 'Register',
  '/admin': 'Admin',
};

function segmentToLabel(segment: string): string {
  return (
    LABELS[`/${segment}`] ??
    segment
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  );
}

interface BreadcrumbItem {
  label: string;
  href: string;
  isCurrent: boolean;
}

function buildCrumbs(pathname: string): BreadcrumbItem[] {
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return [{ label: 'Overview', href: '/', isCurrent: true }];
  }

  const crumbs: BreadcrumbItem[] = [{ label: 'Overview', href: '/', isCurrent: false }];

  let accumulated = '';
  segments.forEach((seg, i) => {
    accumulated += `/${seg}`;
    const isLast = i === segments.length - 1;

    // Skip if it looks like a UUID or numeric ID — show as "Details" or similar
    const isId = /^[0-9a-f-]{8,}$/i.test(seg) || /^\d+$/.test(seg);
    crumbs.push({
      label: isId ? 'Details' : segmentToLabel(seg),
      href: accumulated,
      isCurrent: isLast,
    });
  });

  return crumbs;
}

interface BreadcrumbsProps {
  className?: string;
  /** Override automatic path detection */
  items?: BreadcrumbItem[];
}

export function Breadcrumbs({ className, items }: BreadcrumbsProps) {
  const pathname = usePathname();
  const crumbs = items ?? buildCrumbs(pathname);

  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center', className)}>
      <ol className="flex items-center gap-1 flex-wrap">
        {crumbs.map((crumb, i) => (
          <li key={crumb.href} className="flex items-center gap-1">
            {i > 0 && (
              <ChevronRight
                className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0"
                aria-hidden="true"
              />
            )}
            {crumb.isCurrent ? (
              <span
                className="text-sm font-medium text-[var(--color-text)] truncate max-w-[200px]"
                aria-current="page"
              >
                {i === 0 ? (
                  <span className="flex items-center gap-1">
                    <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">{crumb.label}</span>
                  </span>
                ) : (
                  crumb.label
                )}
              </span>
            ) : (
              <Link
                href={crumb.href}
                className={cn(
                  'text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]',
                  'transition-colors duration-150 truncate max-w-[200px]',
                  i === 0 && 'flex items-center gap-1',
                )}
              >
                {i === 0 ? (
                  <>
                    <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">{crumb.label}</span>
                  </>
                ) : (
                  crumb.label
                )}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
