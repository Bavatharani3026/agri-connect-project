'use client';

import { useEffect, useState } from 'react';
import DashboardShell from '@/components/DashboardShell';

interface User { id: string; email: string; full_name: string; role: string; }
const navItems = [{ href: '/dashboard/officer', label: 'Profile Settings', icon: '👤' }, { href: '/dashboard/officer/requests', label: 'Requests & Quotations', icon: '📋' }];

export default function OfficerLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => { const stored = localStorage.getItem('user'); const token = localStorage.getItem('token'); if (!stored || !token) { window.location.href = '/login'; return; } const parsed: User = JSON.parse(stored); if (parsed.role !== 'officer') { window.location.href = '/login'; return; } setUser(parsed); }, []);
  const handleLogout = () => { localStorage.clear(); window.location.href = '/'; };
  if (!user) return <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-400">Loading...</div>;
  return <DashboardShell user={user} navItems={navItems} accent="amber" badge="🏛️ Officer Portal" onLogout={handleLogout}>{children}</DashboardShell>;
}
