'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  MessageSquare,
  GitBranch,
  Calendar,
  FileText,
  Package,
  BookOpen,
  BarChart3,
  Puzzle,
  Settings,
  ChevronLeft,
  ChevronRight,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui.store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

// ─── Nav Config ───────────────────────────────────────────────────────────────

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  section?: string;
}

const NAV_ITEMS: NavItem[] = [
  // Main
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard, section: 'main' },
  { label: 'Prospects', href: '/prospects', icon: Users, section: 'main' },
  { label: 'Conversations', href: '/conversations', icon: MessageSquare, section: 'main' },
  { label: 'Pipeline', href: '/pipeline', icon: GitBranch, section: 'main' },
  { label: 'Calendar', href: '/calendar', icon: Calendar, section: 'main' },
  // Sales
  { label: 'Quotes', href: '/quotes', icon: FileText, section: 'sales' },
  { label: 'Products', href: '/products', icon: Package, section: 'sales' },
  // Knowledge
  { label: 'Knowledge Base', href: '/knowledge-base', icon: BookOpen, section: 'knowledge' },
  // Insights
  { label: 'Analytics', href: '/analytics', icon: BarChart3, section: 'insights' },
  // Config
  { label: 'Integrations', href: '/integrations', icon: Puzzle, section: 'config' },
  { label: 'Settings', href: '/settings', icon: Settings, section: 'config' },
];

const SECTION_LABELS: Record<string, string> = {
  main: 'Main',
  sales: 'Sales',
  knowledge: 'Knowledge',
  insights: 'Insights',
  config: 'Configuration',
};

// ─── Component ────────────────────────────────────────────────────────────────

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarCollapsed, toggleSidebar } = useUiStore();

  // Group nav items by section
  const sections = NAV_ITEMS.reduce<Record<string, NavItem[]>>((acc, item) => {
    const key = item.section ?? 'main';
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname.startsWith(href);
  };

  return (
    <aside
      className={cn(
        'relative flex flex-col h-screen bg-[var(--color-surface)] border-r border-[var(--color-border)]',
        'transition-all duration-300 ease-in-out shrink-0',
        sidebarCollapsed ? 'w-16' : 'w-64',
      )}
      aria-label="Main navigation"
    >
      {/* Logo */}
      <div
        className={cn(
          'flex items-center gap-3 px-4 py-4 border-b border-[var(--color-border)] shrink-0',
          sidebarCollapsed && 'justify-center px-2',
        )}
      >
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[var(--color-primary)] to-[hsl(var(--primary)/0.7)] flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 text-white" />
        </div>
        {!sidebarCollapsed && (
          <span className="font-bold text-lg text-[var(--color-text)] tracking-tight">
            Selligent
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-1 scrollbar-none">
        {Object.entries(sections).map(([section, items], idx) => (
          <div key={section} className={cn(idx > 0 && 'mt-4')}>
            {!sidebarCollapsed && (
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
                {SECTION_LABELS[section]}
              </p>
            )}
            {sidebarCollapsed && idx > 0 && (
              <div className="mx-2 my-3 h-px bg-[var(--color-border)]" />
            )}
            {items.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium',
                    'transition-all duration-150 group relative',
                    sidebarCollapsed && 'justify-center px-2',
                    active
                      ? 'bg-[hsl(var(--primary)/0.1)] text-[var(--color-primary)]'
                      : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] hover:text-[var(--color-text)]',
                  )}
                  aria-current={active ? 'page' : undefined}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  {/* Active indicator */}
                  {active && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-[var(--color-primary)] rounded-r-full" />
                  )}

                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0 transition-colors',
                      active ? 'text-[var(--color-primary)]' : 'text-current',
                    )}
                  />

                  {!sidebarCollapsed && (
                    <>
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.badge !== undefined && (
                        <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                          {item.badge}
                        </Badge>
                      )}
                    </>
                  )}

                  {/* Tooltip on collapsed */}
                  {sidebarCollapsed && (
                    <span
                      className={cn(
                        'absolute left-full ml-2 px-2 py-1 rounded-md text-xs whitespace-nowrap',
                        'bg-[var(--color-text)] text-[var(--color-surface)]',
                        'opacity-0 pointer-events-none group-hover:opacity-100',
                        'transition-opacity duration-150 z-50',
                      )}
                    >
                      {item.label}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Collapse toggle */}
      <div className="shrink-0 p-2 border-t border-[var(--color-border)]">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={toggleSidebar}
          className={cn('w-full', sidebarCollapsed ? 'justify-center' : 'justify-end')}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </Button>
      </div>
    </aside>
  );
}
