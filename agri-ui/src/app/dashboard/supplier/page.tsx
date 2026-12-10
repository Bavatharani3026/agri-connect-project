'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

export default function SupplierDashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessRegNo, setBusinessRegNo] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    if (!stored || !token) {
      window.location.href = '/login';
      return;
    }
    const parsed: User = JSON.parse(stored);
    if (parsed.role !== 'supplier') {
      window.location.href = '/login';
      return;
    }
    setUser(parsed);

    fetch(`${API_URL}/api/suppliers/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.profile) {
          setBusinessName(data.profile.business_name || '');
          setBusinessAddress(data.profile.business_address || '');
          setBusinessRegNo(data.profile.business_registration_number || '');
          setContactPerson(data.profile.contact_person || '');
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) return;

    setSaving(true);
    setStatusMsg('');

    try {
      const res = await fetch(`${API_URL}/api/suppliers/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          business_name: businessName,
          business_address: businessAddress,
          business_registration_number: businessRegNo,
          contact_person: contactPerson,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setStatusMsg(data.message || 'Failed to update profile');
        return;
      }
      setStatusMsg('Profile saved!');
    } catch {
      setStatusMsg('Network error while saving profile');
    } finally {
      setSaving(false);
    }
  };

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
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-8">
      <div className="bg-white rounded-2xl shadow-md p-8 max-w-md w-full">
        <div className="mb-4 flex items-center justify-between">
          <span className="inline-block bg-blue-100 text-blue-700 rounded-full px-3 py-1 text-xs font-semibold">
            📦 Supplier
          </span>
          <button
            onClick={handleLogout}
            className="text-xs border border-red-300 text-red-600 px-3 py-1 rounded-lg hover:bg-red-50 transition-colors"
          >
            Logout
          </button>
        </div>

        <h1 className="text-2xl font-bold text-gray-800 mb-1">Welcome, {user.full_name}!</h1>
        <p className="text-gray-500 text-sm mb-1">Role: <span className="font-medium text-blue-600">Supplier</span></p>
        <p className="text-gray-400 text-xs mb-6">{user.email}</p>

        <div className="border-t border-gray-100 pt-5">
          <h2 className="text-base font-semibold text-gray-800 mb-3">Profile Settings</h2>
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Business Name</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Agro Seeds & Fertilizers Co."
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Business Address</label>
              <input
                type="text"
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="123 Market Road, Colombo"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Registration Number</label>
              <input
                type="text"
                value={businessRegNo}
                onChange={(e) => setBusinessRegNo(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="BR-123456"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Contact Person</label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Sunil Fernando"
              />
            </div>

            {statusMsg && (
              <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                {statusMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="mt-1 bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
