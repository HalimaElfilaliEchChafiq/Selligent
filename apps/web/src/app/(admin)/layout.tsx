import type { ReactNode } from 'react';
import { Shield } from 'lucide-react';

interface AdminLayoutProps {
  children: ReactNode;
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  return (
    <div className="min-h-screen" style={{ background: 'var(--color-background)' }}>
      {/* Admin header bar */}
      <div
        className="flex items-center gap-3 px-6 h-14 border-b"
        style={{
          background: 'hsl(258 90% 15%)',
          borderColor: 'hsl(258 90% 25%)',
        }}
      >
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center"
          style={{ background: 'hsl(258 90% 66%)' }}
        >
          <Shield className="w-4 h-4 text-white" />
        </div>
        <span className="text-sm font-semibold text-white">Selligent Admin</span>
        <span
          className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
          style={{ background: 'hsl(0 84% 60%)', color: 'white' }}
        >
          Super Admin
        </span>
      </div>

      {/* Page */}
      <main className="p-6">{children}</main>
    </div>
  );
}
