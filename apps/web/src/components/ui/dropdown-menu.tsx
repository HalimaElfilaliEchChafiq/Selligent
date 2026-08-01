'use client';

import {
  createContext,
  useContext,
  useState,
  useRef,
  useCallback,
  useEffect,
  type ReactNode,
  type KeyboardEvent,
} from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Context ──────────────────────────────────────────────────────────────────

interface DropdownContextValue {
  open: boolean;
  close: () => void;
}

const DropdownContext = createContext<DropdownContextValue>({ open: false, close: () => {} });

// ─── Root ─────────────────────────────────────────────────────────────────────

interface DropdownMenuProps {
  children: ReactNode;
  align?: 'start' | 'end' | 'center';
}

function DropdownMenu({ children, align = 'end' }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    function handleKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open]);

  return (
    <DropdownContext.Provider value={{ open, close }}>
      <div ref={ref} className="relative inline-block" data-align={align}>
        {children}
      </div>
    </DropdownContext.Provider>
  );
}

// ─── Trigger ─────────────────────────────────────────────────────────────────

function DropdownMenuTrigger({ children, className }: { children: ReactNode; className?: string }) {
  const ctx = useContext(DropdownContext);
  // We access the setter via a parent toggle — we expose a click handler on the child
  return (
    <div
      className={cn('cursor-pointer', className)}
      onClick={() => {
        // Signal open via custom event so DropdownMenu can intercept
        const el = document.activeElement as HTMLElement;
        el?.dispatchEvent(new CustomEvent('dropdown-toggle', { bubbles: true }));
      }}
    >
      {children}
    </div>
  );
}

// Better: Use a render-prop pattern to pass toggle directly
function DropdownMenuRoot({
  trigger,
  children,
  align = 'end',
}: {
  trigger: (toggle: () => void, open: boolean) => ReactNode;
  children: ReactNode;
  align?: 'start' | 'end' | 'center';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open]);

  const alignClass = {
    start: 'left-0',
    end: 'right-0',
    center: 'left-1/2 -translate-x-1/2',
  }[align];

  return (
    <DropdownContext.Provider value={{ open, close }}>
      <div ref={ref} className="relative inline-block">
        {trigger(toggle, open)}
        {open && (
          <div
            className={cn(
              'absolute top-full mt-1 z-50 min-w-[10rem]',
              'bg-[var(--color-surface)] border border-[var(--color-border)]',
              'rounded-xl shadow-[var(--shadow-lg)] py-1',
              'animate-in fade-in zoom-in-95 duration-150',
              alignClass,
            )}
            role="menu"
          >
            {children}
          </div>
        )}
      </div>
    </DropdownContext.Provider>
  );
}

// ─── Item ─────────────────────────────────────────────────────────────────────

interface DropdownMenuItemProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  destructive?: boolean;
  icon?: ReactNode;
  shortcut?: string;
  className?: string;
}

function DropdownMenuItem({
  children,
  onClick,
  disabled,
  destructive,
  icon,
  shortcut,
  className,
}: DropdownMenuItemProps) {
  const { close } = useContext(DropdownContext);

  const handleClick = () => {
    if (disabled) return;
    onClick?.();
    close();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') handleClick();
  };

  return (
    <div
      role="menuitem"
      tabIndex={disabled ? -1 : 0}
      className={cn(
        'flex items-center gap-2.5 px-3 py-2 mx-1 rounded-lg text-sm cursor-pointer',
        'transition-colors duration-150 select-none',
        disabled
          ? 'opacity-40 cursor-not-allowed'
          : destructive
            ? 'text-[var(--color-error)] hover:bg-[hsl(var(--error)/0.1)]'
            : 'text-[var(--color-text)] hover:bg-[var(--color-surface-2)]',
        className,
      )}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-disabled={disabled}
    >
      {icon && <span className="w-4 h-4 shrink-0 text-current opacity-70">{icon}</span>}
      <span className="flex-1">{children}</span>
      {shortcut && (
        <kbd className="text-xs text-[var(--color-text-muted)] font-mono">{shortcut}</kbd>
      )}
    </div>
  );
}

// ─── Separator ────────────────────────────────────────────────────────────────

function DropdownMenuSeparator() {
  return <div className="my-1 mx-2 h-px bg-[var(--color-border)]" role="separator" />;
}

// ─── Label ────────────────────────────────────────────────────────────────────

function DropdownMenuLabel({ children }: { children: ReactNode }) {
  return (
    <p className="px-3 py-1.5 text-xs font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
      {children}
    </p>
  );
}

// ─── Check Item ───────────────────────────────────────────────────────────────

interface DropdownMenuCheckItemProps extends Omit<DropdownMenuItemProps, 'icon'> {
  checked?: boolean;
}

function DropdownMenuCheckItem({ checked, children, ...props }: DropdownMenuCheckItemProps) {
  return (
    <DropdownMenuItem
      icon={
        <span className="w-4 h-4 flex items-center justify-center">
          {checked && <Check className="w-3.5 h-3.5" />}
        </span>
      }
      {...props}
    >
      {children}
    </DropdownMenuItem>
  );
}

export {
  DropdownMenu,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuCheckItem,
};

// re-export for convenience
export { ChevronRight as DropdownMenuArrow };
