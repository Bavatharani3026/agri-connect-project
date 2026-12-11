'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

export default function OfficerProfilePage() {
  const [department, setDepartment] = useState('');
  const [officeLocation, setOfficeLocation] = useState('');
  const [designation, setDesignation] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    fetch(`${API_URL}/api/officers/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.profile) {
          setDepartment(data.profile.department || '');
          setOfficeLocation(data.profile.office_location || '');
          setDesignation(data.profile.designation || '');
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
      const res = await fetch(`${API_URL}/api/officers/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          department,
          office_location: officeLocation,
          designation,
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
      <p className="text-sm text-gray-500 mb-5">Update your officer office details.</p>

      <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Department</label>
          <input
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500"
            placeholder="Agricultural Extension"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Office Location</label>
          <input
            type="text"
            value={officeLocation}
            onChange={(e) => setOfficeLocation(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500"
            placeholder="District Agricultural Office, Kandy"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Designation</label>
          <input
            type="text"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500"
            placeholder="Senior Agricultural Inspector"
          />
        </div>

        {statusMsg && (
          <p className="text-xs text-yellow-800 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2">
            {statusMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="bg-yellow-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-yellow-700 transition-colors disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
