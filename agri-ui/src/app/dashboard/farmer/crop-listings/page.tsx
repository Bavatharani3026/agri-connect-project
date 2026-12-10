'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

interface CropListing {
  id: string;
  crop_name: string;
  category: string | null;
  variety: string | null;
  quantity: number;
  quantity_unit: string;
  price_per_unit: number;
  harvest_date: string | null;
  location: string;
  description: string | null;
  image_url: string | null;
  status: string;
}

const emptyForm = {
  crop_name: '',
  category: '',
  variety: '',
  quantity: '',
  quantity_unit: 'kg',
  price_per_unit: '',
  harvest_date: '',
  location: '',
  description: '',
  image_url: '',
  status: 'available',
};

export default function CropListingsPage() {
  const [listings, setListings] = useState<CropListing[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const loadListings = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/farmers/crop-listings`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setListings(data.listings || []);
    } catch {}
  };

  useEffect(() => {
    loadListings();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) return;

    setSaving(true);
    setMsg('');

    const payload = {
      crop_name: form.crop_name,
      category: form.category || null,
      variety: form.variety || null,
      quantity: Number(form.quantity),
      quantity_unit: form.quantity_unit,
      price_per_unit: Number(form.price_per_unit),
      harvest_date: form.harvest_date || null,
      location: form.location,
      description: form.description || null,
      image_url: form.image_url || null,
      status: form.status,
    };

    try {
      const url = editingId
        ? `${API_URL}/api/farmers/crop-listings/${editingId}`
        : `${API_URL}/api/farmers/crop-listings`;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setMsg(data.message || 'Failed to save listing');
        return;
      }

      setForm(emptyForm);
      setEditingId(null);
      setMsg(editingId ? 'Crop listing updated!' : 'Crop listing published!');
      loadListings();
    } catch {
      setMsg('Network error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: CropListing) => {
    setEditingId(item.id);
    setForm({
      crop_name: item.crop_name,
      category: item.category || '',
      variety: item.variety || '',
      quantity: String(item.quantity),
      quantity_unit: item.quantity_unit,
      price_per_unit: String(item.price_per_unit),
      harvest_date: item.harvest_date?.slice(0, 10) || '',
      location: item.location,
      description: item.description || '',
      image_url: item.image_url || '',
      status: item.status,
    });
    setMsg('');
  };

  const handleDelete = async (id: string) => {
    const token = localStorage.getItem('token');
    if (!token) return;
    await fetch(`${API_URL}/api/farmers/crop-listings/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    loadListings();
  };

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      available: 'bg-green-100 text-green-800',
      sold: 'bg-blue-100 text-blue-800',
      inactive: 'bg-gray-100 text-gray-600',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Crop Listings</h1>
        <p className="text-sm text-gray-500">Publish harvested crops for sale.</p>
      </div>

      {/* Create / Edit Form */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">
          {editingId ? 'Edit Crop Listing' : 'Publish New Crop'}
        </h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Crop Name *</label>
            <input
              type="text"
              required
              value={form.crop_name}
              onChange={(e) => setForm({ ...form, crop_name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Red Samba Rice"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
            <input
              type="text"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Grains / Vegetables / Fruits"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Variety</label>
            <input
              type="text"
              value={form.variety}
              onChange={(e) => setForm({ ...form, variety: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Organic"
            />
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-700 mb-1">Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                placeholder="100"
              />
            </div>
            <div className="w-28">
              <label className="block text-xs font-medium text-gray-700 mb-1">Unit *</label>
              <input
                type="text"
                required
                value={form.quantity_unit}
                onChange={(e) => setForm({ ...form, quantity_unit: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                placeholder="kg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Price Per Unit *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={form.price_per_unit}
              onChange={(e) => setForm({ ...form, price_per_unit: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="250.00"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Harvest Date</label>
            <input
              type="date"
              value={form.harvest_date}
              onChange={(e) => setForm({ ...form, harvest_date: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Location *</label>
            <input
              type="text"
              required
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Kandy"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            >
              <option value="available">available</option>
              <option value="sold">sold</option>
              <option value="inactive">inactive</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">Image URL</label>
            <input
              type="text"
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="https://..."
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Freshly harvested..."
            />
          </div>

          {msg && (
            <p className="md:col-span-2 text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
              {msg}
            </p>
          )}

          <div className="md:col-span-2 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="bg-green-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-60"
            >
              {saving ? 'Saving…' : editingId ? 'Update Listing' : 'Publish Crop'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                }}
                className="border border-gray-300 text-gray-600 px-4 py-2 rounded-lg text-sm"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Listings */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">My Crop Listings</h2>
        {listings.length === 0 ? (
          <p className="text-sm text-gray-400">No crop listings published yet.</p>
        ) : (
          <div className="space-y-3">
            {listings.map((c) => (
              <div
                key={c.id}
                className="border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-800">{c.crop_name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusBadge(c.status)}`}>
                      {c.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {c.quantity} {c.quantity_unit} • Rs. {c.price_per_unit}/{c.quantity_unit} • {c.location}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleEdit(c)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-50"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(c.id)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-red-300 text-red-600 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
