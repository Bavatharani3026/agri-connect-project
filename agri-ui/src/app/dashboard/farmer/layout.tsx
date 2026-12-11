'use client';

import { useEffect, useState } from 'react';
import DashboardShell from '@/components/DashboardShell';

interface User { id: string; email: string; full_name: string; role: string; }
const navItems = [{ href: '/dashboard/farmer', label: 'Profile Settings', icon: '👤' }, { href: '/dashboard/farmer/supply-requests', label: 'Supply Requests', icon: '📦' }, { href: '/dashboard/farmer/orders', label: 'Supplier Orders', icon: '🛒' }, { href: '/dashboard/farmer/crop-listings', label: 'Crop Listings', icon: '🌾' }, { href: '/dashboard/farmer/marketplace-orders', label: 'Marketplace Orders', icon: '🛍️' }, { href: '/dashboard/farmer/personal-orders', label: 'Personal Orders', icon: '🧾' }];

export default function FarmerLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => { const stored = localStorage.getItem('user'); const token = localStorage.getItem('token'); if (!stored || !token) { window.location.href = '/login'; return; } const parsed: User = JSON.parse(stored); if (parsed.role !== 'farmer') { window.location.href = '/login'; return; } setUser(parsed); }, []);
  const handleLogout = () => { localStorage.clear(); window.location.href = '/'; };
  if (!user) return <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-400">Loading...</div>;
  return <DashboardShell user={user} navItems={navItems} accent="green" badge="🌾 Farmer Portal" onLogout={handleLogout}>{children}</DashboardShell>;
}
