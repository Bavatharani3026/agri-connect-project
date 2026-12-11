'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/config';

interface MarketplaceOrder {
  id: string;
  quantity: number;
  quantity_unit: string;
  price_per_unit: number;
  total_amount: number | null;
  delivery_address: string;
  contact_number: string;
  contact_message: string | null;
  status: string;
  created_at: string;
  crop_listings?: {
    crop_name?: string;
    location?: string;
  };
}

const statuses = ['pending', 'accepted', 'rejected', 'completed', 'cancelled'];

export default function FarmerMarketplaceOrdersPage() {
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const loadOrders = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/farmers/incoming-marketplace-orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) setOrders(data.orders || []);
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    const token = localStorage.getItem('token');
    if (!token) return;
    setMsg('');

    const res = await fetch(`${API_URL}/api/farmers/marketplace/orders/${orderId}/status`, {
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
      loadOrders();
    } else {
      setMsg(data.message || 'Failed to update status.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">Marketplace Orders</h1>
        <p className="text-sm text-gray-500">Orders placed by buyers for your listed crops.</p>
      </div>

      {msg && (
        <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
          {msg}
        </p>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        {loading ? (
          <p className="text-sm text-gray-400">Loading orders…</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-gray-400">No marketplace orders received yet.</p>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => (
              <div
                key={o.id}
                className="border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-800">
                      {o.crop_listings?.crop_name || 'Crop Order'}
                    </span>
                    <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded-full font-medium">
                      {o.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {o.quantity} {o.quantity_unit} × Rs. {o.price_per_unit} ={' '}
                    <strong>Rs. {o.total_amount}</strong>
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    📞 {o.contact_number} • Delivery: {o.delivery_address}
                  </p>
                  {o.contact_message && (
                    <p className="text-xs text-gray-400 mt-0.5">Message: {o.contact_message}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-500">Status:</label>
                  <select
                    value={o.status}
                    onChange={(e) => handleStatusChange(o.id, e.target.value)}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  >
                    {statuses.map((st) => (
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
    </div>
  );
}
