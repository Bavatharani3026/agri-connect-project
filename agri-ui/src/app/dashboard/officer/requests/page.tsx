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
  supplier_id: string;
  supply_request_id: string;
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

export default function OfficerRequestsPage() {
  const [requests, setRequests] = useState<SupplyRequest[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [msg, setMsg] = useState('');

  const loadData = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const [reqRes, quoRes] = await Promise.all([
        fetch(`${API_URL}/api/farmers/all-supply-requests`, {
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

  const updateRequestStatus = async (id: string, status: 'approved' | 'rejected') => {
    const token = localStorage.getItem('token');
    if (!token) return;
    setMsg('');

    const res = await fetch(`${API_URL}/api/farmers/supply-requests/${id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (data.success) {
      setMsg(`Supply request marked as ${status}.`);
      loadData();
    } else {
      setMsg(data.message || 'Failed to update supply request.');
    }
  };

  const updateQuotationStatus = async (
    id: string,
    status: 'under_review' | 'approved' | 'rejected'
  ) => {
    const token = localStorage.getItem('token');
    if (!token) return;
    setMsg('');

    const res = await fetch(`${API_URL}/api/suppliers/quotations/${id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (data.success) {
      setMsg(`Quotation marked as ${status}.`);
      loadData();
    } else {
      setMsg(data.message || 'Failed to update quotation.');
    }
  };

  const badge = (status: string) => {
    const map: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      submitted: 'bg-blue-100 text-blue-800',
      under_review: 'bg-purple-100 text-purple-800',
      approved: 'bg-green-100 text-green-800',
      rejected: 'bg-red-100 text-red-800',
    };
    return map[status] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Supply Requests & Quotations</h1>
        <p className="text-sm text-gray-500">
          Review farmer supply requests and verify supplier quotations.
        </p>
      </div>

      {msg && (
        <p className="text-xs text-yellow-800 bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2">
          {msg}
        </p>
      )}

      {requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 text-sm text-gray-400">
          No supply requests found.
        </div>
      ) : (
        <div className="space-y-5">
          {requests.map((r) => {
            const matchingQuotations = quotations.filter((q) => q.supply_request_id === r.id);
            return (
              <div key={r.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-4">
                {/* Supply Request Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-gray-800">{r.item_name}</span>
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${badge(r.status)}`}>
                        {r.status}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      {r.quantity} {r.quantity_unit} • {r.delivery_location} • Preferred: {r.preferred_date}
                    </p>
                    {r.description && <p className="text-xs text-gray-400 mt-0.5">{r.description}</p>}
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={() => updateRequestStatus(r.id, 'approved')}
                      className="text-xs px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700"
                    >
                      Approve Request
                    </button>
                    <button
                      onClick={() => updateRequestStatus(r.id, 'rejected')}
                      className="text-xs px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700"
                    >
                      Reject Request
                    </button>
                  </div>
                </div>

                {/* Matching Quotations */}
                <div className="border-t border-gray-100 pt-4">
                  <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-3">
                    Supplier Quotations ({matchingQuotations.length})
                  </h3>

                  {matchingQuotations.length === 0 ? (
                    <p className="text-xs text-gray-400">No quotations submitted for this request yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {matchingQuotations.map((q) => (
                        <div
                          key={q.id}
                          className="border border-gray-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-gray-800">{q.product_name}</span>
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${badge(q.status)}`}>
                                {q.status}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">
                              {q.quantity} {q.quantity_unit} × Rs. {q.unit_price} + Delivery Rs. {q.delivery_fee} ={' '}
                              <strong>Rs. {q.total_amount}</strong>
                              {q.estimated_delivery_days ? ` • ${q.estimated_delivery_days} days` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              onClick={() => updateQuotationStatus(q.id, 'under_review')}
                              className="text-xs px-2.5 py-1 rounded-lg border border-purple-300 text-purple-700 bg-white hover:bg-purple-50"
                            >
                              Under Review
                            </button>
                            <button
                              onClick={() => updateQuotationStatus(q.id, 'approved')}
                              className="text-xs px-2.5 py-1 rounded-lg bg-green-600 text-white hover:bg-green-700"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => updateQuotationStatus(q.id, 'rejected')}
                              className="text-xs px-2.5 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
