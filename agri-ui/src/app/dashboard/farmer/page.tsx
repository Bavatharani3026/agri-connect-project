'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

export default function FarmerProfilePage() {
  const [farmName, setFarmName] = useState('');
  const [farmLocation, setFarmLocation] = useState('');
  const [farmSize, setFarmSize] = useState('');
  const [farmSizeUnit, setFarmSizeUnit] = useState('acres');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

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

  return (
<div className="max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
      <h1 className="text-xl font-bold text-gray-800 mb-1">Profile Settings</h1>
      <p className="text-sm text-gray-500 mb-5">Update your farm details.</p>

      <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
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

        <div className="flex gap-3">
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
          <div className="w-32">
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
          className="bg-green-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
