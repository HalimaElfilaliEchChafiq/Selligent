'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Shield,
  LayoutDashboard,
  Building2,
  Activity,
  ScrollText,
  CreditCard,
  ChevronRight,
  LogOut,
} from 'lucide-react';

interface AdminLayoutProps {
  children: ReactNode;
}

const NAV_ITEMS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/admin/tenants', label: 'Tenants', icon: Building2 },
  { href: '/admin/monitoring', label: 'Monitoring', icon: Activity },
  { href: '/admin/logs', label: 'System Logs', icon: ScrollText },
  { href: '/admin/plans', label: 'Plans', icon: CreditCard },
];

export default function AdminLayout({ children }: AdminLayoutProps) {
  const pathname = usePathname();

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  };

  return (
    <div
      className="flex min-h-screen"
      style={{ background: 'var(--color-background)', fontFamily: 'var(--font-sans)' }}
    >
      {/* ─── Sidebar ─── */}
      <aside
        className="w-60 flex-shrink-0 flex flex-col border-r"
        style={{
          background: 'hsl(258 90% 10%)',
          borderColor: 'hsl(258 60% 20%)',
        }}
      >
        {/* Logo */}
        <div
          className="flex items-center gap-3 px-5 h-16 border-b flex-shrink-0"
          style={{ borderColor: 'hsl(258 60% 20%)' }}
        >
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, hsl(258 90% 66%), hsl(280 90% 66%))',
              boxShadow: '0 0 20px hsl(258 90% 66% / 0.4)',
            }}
          >
            <Shield className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-tight">Selligent</p>
            <span
              className="text-[10px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded"
              style={{ background: 'hsl(0 84% 60%)', color: 'white' }}
            >
              Super Admin
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
            const active = isActive(href, exact);
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group"
                style={{
                  background: active ? 'hsl(258 90% 66% / 0.2)' : 'transparent',
                  color: active ? 'hsl(258 90% 80%)' : 'hsl(258 30% 65%)',
                  boxShadow: active ? 'inset 0 0 0 1px hsl(258 90% 66% / 0.3)' : 'none',
                }}
              >
                <Icon
                  className="w-4 h-4 flex-shrink-0 transition-colors"
                  style={{ color: active ? 'hsl(258 90% 75%)' : 'hsl(258 30% 55%)' }}
                />
                <span className="flex-1">{label}</span>
                {active && (
                  <ChevronRight className="w-3.5 h-3.5" style={{ color: 'hsl(258 90% 75%)' }} />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="px-3 py-4 border-t" style={{ borderColor: 'hsl(258 60% 20%)' }}>
          <Link
            href="/dashboard"
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200"
            style={{ color: 'hsl(258 30% 55%)' }}
          >
            <LogOut className="w-4 h-4" />
            <span>Exit Admin</span>
          </Link>
        </div>
      </aside>

      {/* ─── Main content ─── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header
          className="h-16 flex items-center justify-between px-6 border-b flex-shrink-0"
          style={{
            background: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <div
            className="flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full"
            style={{
              background: 'hsl(258 90% 66% / 0.1)',
              color: 'var(--color-primary)',
              border: '1px solid hsl(258 90% 66% / 0.2)',
            }}
          >
            <Shield className="w-3.5 h-3.5" />
            Admin Mode
          </div>

          <div className="flex items-center gap-3">
            <div
              className="w-2 h-2 rounded-full"
              style={{
                background: 'hsl(142 71% 45%)',
                boxShadow: '0 0 6px hsl(142 71% 45% / 0.6)',
              }}
            />
            <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
              System Operational
            </span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
