'use client';
import { ReactNode, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Sidebar } from './Sidebar';

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex h-screen gap-4 p-3 sm:p-4">
      <div className="hidden w-[270px] shrink-0 lg:block"><Sidebar /></div>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-3 left-3 w-[290px] max-w-[85vw]"><Sidebar onNavigate={() => setOpen(false)} /></div>
        </div>
      )}

      <main className="clay clay-white scroll-clay relative min-w-0 flex-1 overflow-y-auto !rounded-[32px] p-4 sm:p-7">
        <button onClick={() => setOpen((o) => !o)} aria-label="Open menu"
          className="clay clay-sm clay-lav mb-4 flex h-11 w-11 items-center justify-center !rounded-2xl lg:hidden">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        {children}
      </main>
    </div>
  );
}
