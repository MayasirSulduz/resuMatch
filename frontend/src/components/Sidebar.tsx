'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Globe, LayoutDashboard, LogOut, MessagesSquare, Settings, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/matching-jobs', label: 'Matching jobs', icon: Sparkles },
  { href: '/jobs-market', label: 'Jobs in market', icon: Globe },
  { href: '/interview-practice', label: 'AI interview practice', icon: MessagesSquare },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const { user, logout } = useAuth();
  const item = (href: string, label: string, Icon: typeof Settings) => {
    const active = path === href || path.startsWith(href + '/');
    return (
      <Link key={href} href={href} onClick={onNavigate} aria-current={active ? 'page' : undefined}
        className={`clay-nav ${active ? 'clay-nav-active' : ''}`}>
        <Icon className={`h-5 w-5 ${active ? '' : 'text-lav-700'}`} strokeWidth={2.4} />
        <span>{label}</span>
      </Link>
    );
  };
  return (
    <aside className="clay clay-lav flex h-full w-full flex-col gap-3 p-4 !rounded-[32px]">
      <div className="mb-3 flex items-center gap-3 px-1 pt-1">
        <div className="clay clay-sm clay-mint flex h-12 w-12 items-center justify-center !rounded-2xl text-xl font-extrabold text-mint-700">R</div>
        <span className="text-xl font-extrabold tracking-tight">Resumatch</span>
      </div>
      <nav className="flex flex-col gap-3" aria-label="Main">{NAV.map((n) => item(n.href, n.label, n.icon))}</nav>
      <div className="mt-auto flex flex-col gap-3">
        <div className="mx-1 h-px bg-lav-400/50" />
        {item('/settings', 'Settings', Settings)}
        <div className="clay clay-sm clay-peach flex items-center gap-3 !rounded-2xl p-2.5">
          <div className="clay clay-sm clay-white flex h-10 w-10 shrink-0 items-center justify-center !rounded-full text-sm font-extrabold text-coral-500">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold">{user.name}</p>
            <p className="truncate text-xs font-medium text-ink-soft">{user.email}</p>
          </div>
          <button onClick={logout} aria-label="Sign out" className="rounded-xl p-2 text-ink-soft transition hover:bg-white/50 hover:text-coral-600">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
