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

export default function FarmerOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    fetch(`${API_URL}/api/farmers/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then(async (profileData) => {
        const farmerId = profileData?.profile?.id;
        if (!farmerId) return;
        const ordersRes = await fetch(`${API_URL}/api/suppliers/orders/by-farmer/${farmerId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const ordersData = await ordersRes.json();
        if (ordersData.success) setOrders(ordersData.orders || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const badge = (status: string) => {
    const map: Record<string, string> = {
      confirmed: 'bg-blue-100 text-blue-800',
      processing: 'bg-yellow-100 text-yellow-800',
      ready_for_dispatch: 'bg-purple-100 text-purple-800',
      dispatched: 'bg-indigo-100 text-indigo-800',
      delivered: 'bg-green-100 text-green-800',
      cancelled: 'bg-red-100 text-red-800',
    };
    return map[status] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-800">My Orders to Suppliers</h1>
        <p className="text-sm text-gray-500">Track delivery status of your confirmed supplier orders.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        {loading ? (
          <p className="text-sm text-gray-400">Loading orders…</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-gray-400">You have not placed any orders yet.</p>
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
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${badge(o.status)}`}>
                      {o.status.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Total: <strong>Rs. {o.total_amount}</strong> • Delivery: {o.delivery_address}
                  </p>
                </div>
                {o.order_date && (
                  <span className="text-xs text-gray-400">
                    {new Date(o.order_date).toLocaleDateString()}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
