'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

interface Order {
  id: string;
  order_number: string;
  total_amount: number;
  delivery_address: string;
  status: string;
  order_date: string;
}

interface Quotation {
  id: string;
  product_name: string;
  quantity: number;
  quantity_unit: string;
  unit_price: number;
  delivery_fee: number;
  total_amount: number | null;
  status: string;
}

const orderStatuses = [
  'confirmed',
  'processing',
  'ready_for_dispatch',
  'dispatched',
  'delivered',
  'cancelled',
];

export default function SupplierOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [msg, setMsg] = useState('');

  const loadData = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const [ordRes, quoRes] = await Promise.all([
        fetch(`${API_URL}/api/suppliers/orders`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/api/suppliers/quotations`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      const ordData = await ordRes.json();
      const quoData = await quoRes.json();
      if (ordData.success) setOrders(ordData.orders || []);
      if (quoData.success) setQuotations(quoData.quotations || []);
    } catch {}
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    const token = localStorage.getItem('token');
    if (!token) return;
    setMsg('');

    const res = await fetch(`${API_URL}/api/suppliers/orders/${orderId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: newStatus }),
    });
    const data = await res.json();
    if (data.success) {
      setMsg(`Order status updated to ${newStatus}.`);
      loadData();
    } else {
      setMsg(data.message || 'Failed to update status.');
    }
  };

  const selectedQuotations = quotations.filter((q) => q.status === 'selected');
  const declinedQuotations = quotations.filter((q) => q.status === 'declined');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Orders & Responses</h1>
        <p className="text-sm text-gray-500">
          Manage confirmed orders and review selected or declined quotations.
        </p>
      </div>

      {msg && (
        <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
          {msg}
        </p>
      )}

      {/* Selected Orders with Delivery Status Update */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">
          Confirmed Orders ({orders.length})
        </h2>
        {orders.length === 0 ? (
          <p className="text-sm text-gray-400">No confirmed orders yet.</p>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => (
              <div
                key={o.id}
                className="border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-800">{o.order_number}</span>
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-medium">
                      {o.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Total: <strong>Rs. {o.total_amount}</strong> • Delivery Address: {o.delivery_address}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-500">Delivery Status:</label>
                  <select
                    value={o.status}
                    onChange={(e) => handleStatusChange(o.id, e.target.value)}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  >
                    {orderStatuses.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected Quotations */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-3">
          Selected Quotations ({selectedQuotations.length})
        </h2>
        {selectedQuotations.length === 0 ? (
          <p className="text-sm text-gray-400">No selected quotations yet.</p>
        ) : (
          <div className="space-y-2">
            {selectedQuotations.map((q) => (
              <div key={q.id} className="border border-gray-200 rounded-xl p-3 flex justify-between items-center">
                <div>
                  <span className="text-sm font-semibold text-gray-800">{q.product_name}</span>
                  <p className="text-xs text-gray-500">
                    {q.quantity} {q.quantity_unit} • Total: Rs. {q.total_amount}
                  </p>
                </div>
                <span className="text-xs bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full">selected</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Declined Quotations */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-3">
          Declined Quotations ({declinedQuotations.length})
        </h2>
        {declinedQuotations.length === 0 ? (
          <p className="text-sm text-gray-400">No declined quotations.</p>
        ) : (
          <div className="space-y-2">
            {declinedQuotations.map((q) => (
              <div key={q.id} className="border border-gray-200 rounded-xl p-3 flex justify-between items-center">
                <div>
                  <span className="text-sm font-semibold text-gray-800">{q.product_name}</span>
                  <p className="text-xs text-gray-500">
                    {q.quantity} {q.quantity_unit} • Total: Rs. {q.total_amount}
                  </p>
                </div>
                <span className="text-xs bg-gray-100 text-gray-600 px-2.5 py-0.5 rounded-full">declined</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
