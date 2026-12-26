'use client';

import { useState } from 'react';
import {
  Search,
  Bell,
  Sun,
  Moon,
  Monitor,
  LogOut,
  User,
  Settings,
  ChevronDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenuRoot,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { useAuth } from '@/hooks/use-auth';
import { useUiStore, type Theme } from '@/stores/ui.store';
import { useNotificationStore } from '@/stores/notification.store';
import { cn } from '@/lib/utils';

const THEME_ICONS: Record<Theme, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

export function Topbar() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useUiStore();
  const { unreadCount, notifications, markAsRead, markAllAsRead } = useNotificationStore();
  const [searchFocused, setSearchFocused] = useState(false);

  const ThemeIcon = THEME_ICONS[theme];

  return (
    <header className="flex items-center gap-4 px-6 h-14 border-b border-[var(--color-border)] bg-[var(--color-surface)] shrink-0">
      {/* Breadcrumbs */}
      <div className="flex-1 min-w-0">
        <Breadcrumbs />
      </div>

      {/* Search */}
      <div
        className={cn(
          'hidden md:flex items-center gap-2 h-9 px-3 rounded-lg border',
          'bg-[var(--color-surface-2)] transition-all duration-200',
          searchFocused
            ? 'border-[var(--color-primary)] ring-1 ring-[var(--color-primary)] w-72'
            : 'border-[var(--color-border)] w-52',
        )}
      >
        <Search className="w-4 h-4 text-[var(--color-text-muted)] shrink-0" />
        <input
          type="search"
          placeholder="Search…"
          className="flex-1 bg-transparent text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          aria-label="Global search"
        />
        <kbd className="hidden lg:inline-flex items-center gap-1 text-[10px] text-[var(--color-text-muted)] font-mono border border-[var(--color-border)] rounded px-1">
          ⌘K
        </kbd>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1">
        {/* Theme toggle */}
        <DropdownMenuRoot
          align="end"
          trigger={(toggle) => (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={`Current theme: ${theme}`}
            >
              <ThemeIcon className="w-4 h-4" />
            </Button>
          )}
        >
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          {THEME_OPTIONS.map((opt) => {
            const Icon = THEME_ICONS[opt.value];
            return (
              <DropdownMenuItem
                key={opt.value}
                icon={<Icon className="w-4 h-4" />}
                onClick={() => setTheme(opt.value)}
              >
                {opt.label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuRoot>

        {/* Notifications */}
        <DropdownMenuRoot
          align="end"
          trigger={(toggle) => (
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggle}
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              >
                <Bell className="w-4 h-4" />
              </Button>
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[var(--color-error)] text-white text-[10px] font-bold flex items-center justify-center pointer-events-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </div>
          )}
        >
          <DropdownMenuLabel>Notifications</DropdownMenuLabel>
          {notifications.length === 0 ? (
            <div className="px-3 py-6 text-center">
              <p className="text-sm text-[var(--color-text-muted)]">You&apos;re all caught up 🎉</p>
            </div>
          ) : (
            <>
              {notifications.slice(0, 6).map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  onClick={() => {
                    markAsRead(n.id);
                    if (n.href) window.location.assign(n.href);
                  }}
                >
                  <span className="flex flex-col gap-0.5 max-w-[260px]">
                    <span className={cn('text-sm', !n.read && 'font-semibold')}>{n.title}</span>
                    {n.message && (
                      <span className="text-xs text-[var(--color-text-muted)] line-clamp-2">
                        {n.message}
                      </span>
                    )}
                  </span>
                </DropdownMenuItem>
              ))}
              {unreadCount > 0 && (
                <DropdownMenuItem onClick={markAllAsRead}>Mark all as read</DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuRoot>

        {/* User menu */}
        <DropdownMenuRoot
          align="end"
          trigger={(toggle, open) => (
            <button
              onClick={toggle}
              className={cn(
                'flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg',
                'transition-colors duration-150',
                open ? 'bg-[var(--color-surface-2)]' : 'hover:bg-[var(--color-surface-2)]',
              )}
              aria-label="User menu"
              aria-expanded={open}
            >
              <Avatar name={user?.name ?? 'User'} src={user?.avatarUrl} size="sm" />
              <div className="hidden md:flex flex-col items-start leading-none">
                <span className="text-sm font-medium text-[var(--color-text)] truncate max-w-[120px]">
                  {user?.name ?? 'User'}
                </span>
                <span className="text-[10px] text-[var(--color-text-muted)] capitalize">
                  {user?.role}
                </span>
              </div>
              <ChevronDown
                className={cn(
                  'w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform',
                  open && 'rotate-180',
                )}
              />
            </button>
          )}
        >
          <div className="px-3 py-2 mb-1">
            <p className="text-sm font-semibold text-[var(--color-text)]">{user?.name}</p>
            <p className="text-xs text-[var(--color-text-muted)]">{user?.email}</p>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={<User className="w-4 h-4" />}>Profile</DropdownMenuItem>
          <DropdownMenuItem icon={<Settings className="w-4 h-4" />}>Settings</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            icon={<LogOut className="w-4 h-4" />}
            destructive
            onClick={() => void logout()}
          >
            Sign out
          </DropdownMenuItem>
        </DropdownMenuRoot>
      </div>
    </header>
  );
}
