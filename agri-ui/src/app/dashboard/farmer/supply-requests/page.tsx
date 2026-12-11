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

interface Quotation {
  id: string;
  supplier_id: string;
  supply_request_id: string;
  farmer_id: string;
  product_name: string;
  quantity: number;
  quantity_unit: string;
  unit_price: number;
  delivery_fee: number;
  total_amount: number | null;
  estimated_delivery_days: number | null;
  description: string | null;
  status: string;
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
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<SupplyRequest | null>(null);
  const [orderingQuotation, setOrderingQuotation] = useState<Quotation | null>(null);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const loadData = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const [reqRes, quoRes] = await Promise.all([
        fetch(`${API_URL}/api/farmers/supply-requests`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/api/suppliers/all-quotations`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      const reqData = await reqRes.json();
      const quoData = await quoRes.json();
      if (reqData.success) setRequests(reqData.requests || []);
      if (quoData.success) setQuotations(quoData.quotations || []);
    } catch {}
  };

  useEffect(() => {
    loadData();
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
      loadData();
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
    loadData();
  };

  const handleDeclineQuotation = async (quotationId: string) => {
    const token = localStorage.getItem('token');
    if (!token) return;
    const res = await fetch(`${API_URL}/api/suppliers/quotations/${quotationId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: 'declined' }),
    });
    const data = await res.json();
    if (data.success) {
      setMsg('Quotation declined.');
      loadData();
    }
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderingQuotation) return;
    const token = localStorage.getItem('token');
    if (!token) return;

    const res = await fetch(`${API_URL}/api/suppliers/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        quotation_id: orderingQuotation.id,
        delivery_address: deliveryAddress,
      }),
    });
    const text = await res.text();
    let data: { success?: boolean; message?: string; order?: { order_number?: string } } | null = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      setMsg(`Server error (${res.status}): ${text}`);
      return;
    }

    if (!data) {
      setMsg(`Server returned empty response (${res.status}). Make sure Supplier Service is restarted.`);
      return;
    }

    if (res.ok && data.success) {
      setMsg(`Order ${data.order?.order_number} confirmed!`);
      setOrderingQuotation(null);
      setDeliveryAddress('');
      loadData();
    } else {
      setMsg(data.message || `Failed to place order (${res.status})`);
    }
  };

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      approved: 'bg-green-100 text-green-800',
      selected: 'bg-blue-100 text-blue-800',
      declined: 'bg-gray-100 text-gray-600',
      rejected: 'bg-red-100 text-red-800',
      cancelled: 'bg-gray-100 text-gray-600',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  const selectedQuotations = selected
    ? quotations.filter(
        (q) =>
          q.supply_request_id === selected.id &&
          ['approved', 'selected', 'declined'].includes(q.status)
      )
    : [];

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
                    onClick={() => {
                      setSelected(r);
                      setOrderingQuotation(null);
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    Details & Quotations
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

      {/* Request Details + Track Status + Approved Quotations */}
      {selected && (
        <div className="bg-white rounded-2xl shadow-sm border border-green-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-gray-800">Request Details: {selected.item_name}</h3>
            <button onClick={() => setSelected(null)} className="text-xs text-gray-400 hover:text-gray-600">
              Close ✕
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-gray-600">
            <div><strong>Category:</strong> {selected.category || '—'}</div>
            <div><strong>Quantity:</strong> {selected.quantity} {selected.quantity_unit}</div>
            <div><strong>Location:</strong> {selected.delivery_location}</div>
            <div><strong>Preferred Date:</strong> {selected.preferred_date}</div>
            <div className="sm:col-span-2"><strong>Description:</strong> {selected.description || '—'}</div>
          </div>

          <div className="border-t border-gray-100 pt-3">
            <p className="text-xs font-semibold text-gray-700 mb-1">Officer Verification Status</p>
            <span className={`inline-block text-xs px-2.5 py-1 rounded-full font-medium ${statusBadge(selected.status)}`}>
              {selected.status === 'pending' && 'Pending Officer Verification'}
              {selected.status === 'approved' && 'Approved by Officer'}
              {selected.status === 'rejected' && 'Rejected by Officer'}
              {selected.status === 'cancelled' && 'Cancelled by Farmer'}
            </span>
          </div>

          <div className="border-t border-gray-100 pt-3">
            <p className="text-xs font-semibold text-gray-700 mb-2">
              Approved Quotations ({selectedQuotations.length})
            </p>
            {selectedQuotations.length === 0 ? (
              <p className="text-xs text-gray-400">No approved quotations yet.</p>
            ) : (
              <div className="space-y-2.5">
                {selectedQuotations.map((q) => (
                  <div key={q.id} className="border border-gray-200 rounded-xl p-3.5 bg-gray-50 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-gray-800">{q.product_name}</span>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusBadge(q.status)}`}>
                            {q.status}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {q.quantity} {q.quantity_unit} × Rs. {q.unit_price} + Delivery Rs. {q.delivery_fee} ={' '}
                          <strong>Rs. {q.total_amount}</strong>
                          {q.estimated_delivery_days ? ` • ${q.estimated_delivery_days} days` : ''}
                        </p>
                      </div>

                      {q.status === 'approved' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              setOrderingQuotation(q);
                              setDeliveryAddress(selected.delivery_location);
                            }}
                            className="text-xs px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700"
                          >
                            Select & Order
                          </button>
                          <button
                            onClick={() => handleDeclineQuotation(q.id)}
                            className="text-xs px-3 py-1.5 rounded-lg border border-red-300 text-red-600 bg-white hover:bg-red-50"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>

                    {orderingQuotation?.id === q.id && (
                      <form onSubmit={handleConfirmOrder} className="border-t border-gray-200 pt-3 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          required
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Enter delivery address..."
                          className="flex-1 border border-gray-300 rounded-lg px-3 py-1.5 text-xs bg-white"
                        />
                        <button
                          type="submit"
                          className="text-xs px-4 py-1.5 rounded-lg bg-green-600 text-white font-medium hover:bg-green-700"
                        >
                          Confirm Order
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrderingQuotation(null)}
                          className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 bg-white"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
