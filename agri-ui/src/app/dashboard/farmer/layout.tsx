'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

const navItems = [
  { href: '/dashboard/farmer', label: 'Profile Settings', icon: '👤' },
  { href: '/dashboard/farmer/supply-requests', label: 'Supply Requests', icon: '📦' },
  { href: '/dashboard/farmer/orders', label: 'Supplier Orders', icon: '🛒' },
  { href: '/dashboard/farmer/crop-listings', label: 'Crop Listings', icon: '🌾' },
  { href: '/dashboard/farmer/marketplace-orders', label: 'Marketplace Orders', icon: '🛍️' },
  { href: '/dashboard/farmer/personal-orders', label: 'Personal Orders', icon: '🧾' },
];

export default function FarmerLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const stored = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    if (!stored || !token) {
      window.location.href = '/login';
      return;
    }
    const parsed: User = JSON.parse(stored);
    if (parsed.role !== 'farmer') {
      window.location.href = '/login';
      return;
    }
    setUser(parsed);
  }, []);

  const handleLogout = () => {
    localStorage.clear();
    window.location.href = '/';
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-400">Loading…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-gray-200 flex flex-col justify-between p-5">
        <div>
          <div className="mb-6">
            <span className="inline-block bg-green-100 text-green-700 rounded-full px-3 py-1 text-xs font-semibold mb-2">
              🌾 Farmer Portal
            </span>
            <h2 className="text-lg font-bold text-gray-800 truncate">{user.full_name}</h2>
            <p className="text-xs text-gray-400 truncate">{user.email}</p>
          </div>

          <nav className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-green-600 text-white'
                      : 'text-gray-700 hover:bg-green-50 hover:text-green-700'
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <button
          onClick={handleLogout}
          className="mt-6 w-full border border-red-300 text-red-600 py-2 rounded-lg text-sm font-medium hover:bg-red-50 transition-colors"
        >
          Logout
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-10 max-w-5xl">{children}</main>
    </div>
  );
}
