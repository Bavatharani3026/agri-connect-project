'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

export default function FarmerDashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [farmName, setFarmName] = useState('');
  const [farmLocation, setFarmLocation] = useState('');
  const [farmSize, setFarmSize] = useState('');
  const [farmSizeUnit, setFarmSizeUnit] = useState('acres');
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
    if (parsed.role !== 'farmer') {
      window.location.href = '/login';
      return;
    }
    setUser(parsed);

    fetch(`${API_URL}/api/farmers/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.profile) {
          setFarmName(data.profile.farm_name || '');
          setFarmLocation(data.profile.farm_location || '');
          setFarmSize(data.profile.farm_size != null ? String(data.profile.farm_size) : '');
          setFarmSizeUnit(data.profile.farm_size_unit || 'acres');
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
      const res = await fetch(`${API_URL}/api/farmers/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          farm_name: farmName,
          farm_location: farmLocation,
          farm_size: farmSize ? Number(farmSize) : null,
          farm_size_unit: farmSizeUnit,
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
          <span className="inline-block bg-green-100 text-green-700 rounded-full px-3 py-1 text-xs font-semibold">
            🌾 Farmer
          </span>
          <button
            onClick={handleLogout}
            className="text-xs border border-red-300 text-red-600 px-3 py-1 rounded-lg hover:bg-red-50 transition-colors"
          >
            Logout
          </button>
        </div>

        <h1 className="text-2xl font-bold text-gray-800 mb-1">Welcome, {user.full_name}!</h1>
        <p className="text-gray-500 text-sm mb-1">Role: <span className="font-medium text-green-600">Farmer</span></p>
        <p className="text-gray-400 text-xs mb-6">{user.email}</p>

        <div className="border-t border-gray-100 pt-5">
          <h2 className="text-base font-semibold text-gray-800 mb-3">Profile Settings</h2>
          <form onSubmit={handleSaveProfile} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Farm Name</label>
              <input
                type="text"
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Green Valley Farm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Farm Location</label>
              <input
                type="text"
                value={farmLocation}
                onChange={(e) => setFarmLocation(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                placeholder="Kandy, Central Province"
              />
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-xs font-medium text-gray-700 mb-1">Farm Size</label>
                <input
                  type="number"
                  step="0.01"
                  value={farmSize}
                  onChange={(e) => setFarmSize(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                  placeholder="5.5"
                />
              </div>
              <div className="w-28">
                <label className="block text-xs font-medium text-gray-700 mb-1">Unit</label>
                <select
                  value={farmSizeUnit}
                  onChange={(e) => setFarmSizeUnit(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                >
                  <option value="acres">acres</option>
                  <option value="hectares">hectares</option>
                  <option value="perches">perches</option>
                </select>
              </div>
            </div>

            {statusMsg && (
              <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                {statusMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="mt-1 bg-green-600 text-white py-2 rounded-lg font-medium hover:bg-green-700 transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Profile'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
