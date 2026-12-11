'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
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

export default function SupplierMarketplaceOrdersPage() {
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    fetch(`${API_URL}/api/farmers/my-marketplace-orders`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setOrders(data.orders || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const badge = (status: string) => {
    const map: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      accepted: 'bg-blue-100 text-blue-800',
      rejected: 'bg-red-100 text-red-800',
      completed: 'bg-green-100 text-green-800',
      cancelled: 'bg-gray-100 text-gray-600',
    };
    return map[status] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800">My Marketplace Orders</h1>
          <p className="text-sm text-gray-500">Crops you ordered from farmers in the marketplace.</p>
        </div>
        <Link
          href="/marketplace"
          className="text-xs px-3 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
        >
          Browse Marketplace
        </Link>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        {loading ? (
          <p className="text-sm text-gray-400">Loading orders…</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-gray-400">You have not ordered any crops from the marketplace yet.</p>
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
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${badge(o.status)}`}>
                      {o.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {o.quantity} {o.quantity_unit} × Rs. {o.price_per_unit} ={' '}
                    <strong>Rs. {o.total_amount}</strong> • Delivery: {o.delivery_address}
                  </p>
                </div>
                {o.created_at && (
                  <span className="text-xs text-gray-400">
                    {new Date(o.created_at).toLocaleDateString()}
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
