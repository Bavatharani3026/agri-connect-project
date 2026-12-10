'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

interface SupplyRequest {
  id: string;
  item_name: string;
  category: string | null;
  quantity: number;
  quantity_unit: string;
  delivery_location: string;
  preferred_date: string;
  description: string | null;
  status: string;
  created_at: string;
}

const emptyForm = {
  item_name: '',
  category: '',
  quantity: '',
  quantity_unit: 'kg',
  delivery_location: '',
  preferred_date: '',
  description: '',
};

export default function SupplyRequestsPage() {
  const [requests, setRequests] = useState<SupplyRequest[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<SupplyRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const loadRequests = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/farmers/supply-requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setRequests(data.requests || []);
    } catch {}
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) return;

    setSaving(true);
    setMsg('');

    const payload = {
      item_name: form.item_name,
      category: form.category || null,
      quantity: Number(form.quantity),
      quantity_unit: form.quantity_unit,
      delivery_location: form.delivery_location,
      preferred_date: form.preferred_date,
      description: form.description || null,
    };

    try {
      const url = editingId
        ? `${API_URL}/api/farmers/supply-requests/${editingId}`
        : `${API_URL}/api/farmers/supply-requests`;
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
        setMsg(data.message || 'Failed to save request');
        return;
      }

      setForm(emptyForm);
      setEditingId(null);
      setMsg(editingId ? 'Request updated!' : 'Supply request submitted!');
      loadRequests();
    } catch {
      setMsg('Network error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (req: SupplyRequest) => {
    setEditingId(req.id);
    setForm({
      item_name: req.item_name,
      category: req.category || '',
      quantity: String(req.quantity),
      quantity_unit: req.quantity_unit,
      delivery_location: req.delivery_location,
      preferred_date: req.preferred_date?.slice(0, 10) || '',
      description: req.description || '',
    });
    setMsg('');
  };

  const handleCancel = async (id: string) => {
    const token = localStorage.getItem('token');
    if (!token) return;
    await fetch(`${API_URL}/api/farmers/supply-requests/${id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (selected?.id === id) setSelected(null);
    loadRequests();
  };

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
      cancelled: 'bg-gray-100 text-gray-600',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Supply Requests</h1>
        <p className="text-sm text-gray-500">Request agricultural supplies from regional suppliers.</p>
      </div>

      {/* Create / Edit Form */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">
          {editingId ? 'Edit Pending Request' : 'Create Supply Request'}
        </h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Item Name *</label>
            <input
              type="text"
              required
              value={form.item_name}
              onChange={(e) => setForm({ ...form, item_name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="NPK Fertilizer"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
            <input
              type="text"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Fertilizer / Seeds / Tools"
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
                placeholder="50"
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
            <label className="block text-xs font-medium text-gray-700 mb-1">Preferred Date *</label>
            <input
              type="date"
              required
              value={form.preferred_date}
              onChange={(e) => setForm({ ...form, preferred_date: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">Delivery Location *</label>
            <input
              type="text"
              required
              value={form.delivery_location}
              onChange={(e) => setForm({ ...form, delivery_location: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Farm Road, Kandy"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Additional notes..."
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
              {saving ? 'Saving…' : editingId ? 'Update Request' : 'Submit Request'}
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

      {/* Submitted Requests List */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">My Supply Requests</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-gray-400">No supply requests submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div
                key={r.id}
                className="border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-800">{r.item_name}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusBadge(r.status)}`}>
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {r.quantity} {r.quantity_unit} • {r.delivery_location} • Preferred: {r.preferred_date}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => setSelected(r)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Details
                  </button>
                  {r.status === 'pending' && (
                    <>
                      <button
                        onClick={() => handleEdit(r)}
                        className="text-xs px-3 py-1.5 rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-50"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleCancel(r.id)}
                        className="text-xs px-3 py-1.5 rounded-lg border border-red-300 text-red-600 hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Request Details + Track Status + Quotations */}
      {selected && (
        <div className="bg-white rounded-2xl shadow-sm border border-green-200 p-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-gray-800">Request Details: {selected.item_name}</h3>
            <button onClick={() => setSelected(null)} className="text-xs text-gray-400 hover:text-gray-600">
              Close ✕
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-gray-600 mb-4">
            <div><strong>Category:</strong> {selected.category || '—'}</div>
            <div><strong>Quantity:</strong> {selected.quantity} {selected.quantity_unit}</div>
            <div><strong>Location:</strong> {selected.delivery_location}</div>
            <div><strong>Preferred Date:</strong> {selected.preferred_date}</div>
            <div className="sm:col-span-2"><strong>Description:</strong> {selected.description || '—'}</div>
          </div>

          <div className="border-t border-gray-100 pt-3 mb-3">
            <p className="text-xs font-semibold text-gray-700 mb-1">Officer Verification Status</p>
            <span className={`inline-block text-xs px-2.5 py-1 rounded-full font-medium ${statusBadge(selected.status)}`}>
              {selected.status === 'pending' && 'Pending Officer Verification'}
              {selected.status === 'approved' && 'Approved by Officer'}
              {selected.status === 'rejected' && 'Rejected by Officer'}
              {selected.status === 'cancelled' && 'Cancelled by Farmer'}
            </span>
          </div>

          <div className="border-t border-gray-100 pt-3">
            <p className="text-xs font-semibold text-gray-700 mb-1">Supplier Quotations</p>
            <p className="text-xs text-gray-400">No quotations received yet.</p>
          </div>
        </div>
      )}
    </div>
  );
}
