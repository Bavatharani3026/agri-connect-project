'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

interface SupplyRequest {
  id: string;
  farmer_id: string;
  item_name: string;
  category: string | null;
  quantity: number;
  quantity_unit: string;
  delivery_location: string;
  preferred_date: string;
  description: string | null;
  status: string;
}

interface Quotation {
  id: string;
  supply_request_id: string;
  product_name: string;
  quantity: number;
  quantity_unit: string;
  unit_price: number;
  delivery_fee: number;
  total_amount: number | null;
  estimated_delivery_days: number | null;
  status: string;
  valid_until: string | null;
}

export default function SupplierRequestsPage() {
  const [requests, setRequests] = useState<SupplyRequest[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [selectedReq, setSelectedReq] = useState<SupplyRequest | null>(null);
  const [form, setForm] = useState({
    product_name: '',
    quantity: '',
    quantity_unit: 'kg',
    unit_price: '',
    delivery_fee: '0',
    estimated_delivery_days: '',
    valid_until: '',
    description: '',
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const loadData = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const [reqRes, quoRes] = await Promise.all([
        fetch(`${API_URL}/api/farmers/all-supply-requests`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/api/suppliers/quotations`, {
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

  const openQuotationForm = (req: SupplyRequest) => {
    setSelectedReq(req);
    setForm({
      product_name: req.item_name,
      quantity: String(req.quantity),
      quantity_unit: req.quantity_unit,
      unit_price: '',
      delivery_fee: '0',
      estimated_delivery_days: '3',
      valid_until: '',
      description: '',
    });
    setMsg('');
  };

  const handleSubmitQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReq) return;
    const token = localStorage.getItem('token');
    if (!token) return;

    setSaving(true);
    setMsg('');

    try {
      const res = await fetch(`${API_URL}/api/suppliers/quotations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          supply_request_id: selectedReq.id,
          farmer_id: selectedReq.farmer_id,
          product_name: form.product_name,
          quantity: Number(form.quantity),
          quantity_unit: form.quantity_unit,
          unit_price: Number(form.unit_price),
          delivery_fee: Number(form.delivery_fee || 0),
          estimated_delivery_days: form.estimated_delivery_days ? Number(form.estimated_delivery_days) : null,
          valid_until: form.valid_until || null,
          description: form.description || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setMsg(data.message || 'Failed to submit quotation');
        return;
      }

      setMsg('Quotation submitted!');
      setSelectedReq(null);
      loadData();
    } catch {
      setMsg('Network error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Farmer Supply Requests</h1>
        <p className="text-sm text-gray-500">View supply requests from farmers and submit quotations.</p>
      </div>

      {msg && (
        <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
          {msg}
        </p>
      )}

      {/* Quotation Form */}
      {selectedReq && (
        <div className="bg-white rounded-2xl shadow-sm border border-blue-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-800">
              Submit Quotation for: {selectedReq.item_name}
            </h2>
            <button onClick={() => setSelectedReq(null)} className="text-xs text-gray-400 hover:text-gray-600">
              Close ✕
            </button>
          </div>
          <form onSubmit={handleSubmitQuotation} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={form.product_name}
                onChange={(e) => setForm({ ...form, product_name: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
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
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Unit Price *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={form.unit_price}
                onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                placeholder="1200.00"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Delivery Fee</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.delivery_fee}
                onChange={(e) => setForm({ ...form, delivery_fee: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Estimated Delivery (Days)</label>
              <input
                type="number"
                value={form.estimated_delivery_days}
                onChange={(e) => setForm({ ...form, estimated_delivery_days: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Valid Until</label>
              <input
                type="date"
                value={form.valid_until}
                onChange={(e) => setForm({ ...form, valid_until: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                placeholder="Quotation notes..."
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? 'Submitting…' : 'Submit Quotation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Open Farmer Supply Requests */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">Available Supply Requests</h2>
        {requests.length === 0 ? (
          <p className="text-sm text-gray-400">No farmer supply requests available.</p>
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
                    {r.category && (
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {r.category}
                      </span>
                    )}
                    <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {r.quantity} {r.quantity_unit} • {r.delivery_location} • Preferred: {r.preferred_date}
                  </p>
                  {r.description && <p className="text-xs text-gray-400 mt-0.5">{r.description}</p>}
                </div>

                <button
                  onClick={() => openQuotationForm(r)}
                  className="text-xs px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
                >
                  Submit Quotation
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Submitted Quotations */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">My Submitted Quotations</h2>
        {quotations.length === 0 ? (
          <p className="text-sm text-gray-400">No quotations submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {quotations.map((q) => (
              <div key={q.id} className="border border-gray-200 rounded-xl p-4 flex justify-between items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-800">{q.product_name}</span>
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                      {q.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {q.quantity} {q.quantity_unit} × Rs. {q.unit_price} + Delivery Rs. {q.delivery_fee} ={' '}
                    <strong>Rs. {q.total_amount}</strong>
                  </p>
                </div>
                {q.estimated_delivery_days && (
                  <span className="text-xs text-gray-500">{q.estimated_delivery_days} days</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
