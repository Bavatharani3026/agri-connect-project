'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { API_URL } from '@/config';

interface CropDetail {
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
}

interface FarmerContact {
  farm_name: string | null;
  full_name: string | null;
  phone: string | null;
  email: string | null;
}

export default function CropDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [crop, setCrop] = useState<CropDetail | null>(null);
  const [farmer, setFarmer] = useState<FarmerContact | null>(null);
  const [loading, setLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const [quantity, setQuantity] = useState('1');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setIsLoggedIn(Boolean(localStorage.getItem('token')));
    if (!id) return;

    fetch(`${API_URL}/api/farmers/marketplace/${id}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.crop) {
          setCrop(data.crop);
          setFarmer(data.farmer || null);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crop) return;
    const token = localStorage.getItem('token');
    if (!token) {
      setMsg('Please login first to place an order.');
      return;
    }

    setSubmitting(true);
    setMsg('');

    try {
      const res = await fetch(`${API_URL}/api/farmers/marketplace/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          crop_listing_id: crop.id,
          quantity: Number(quantity),
          delivery_address: deliveryAddress,
          contact_number: contactNumber,
          contact_message: contactMessage || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setMsg(data.message || 'Failed to place order');
        return;
      }

      setMsg('Order placed successfully! You can track it in your dashboard.');
      setDeliveryAddress('');
      setContactNumber('');
      setContactMessage('');
    } catch {
      setMsg('Network error while placing order');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-400">Loading…</p>
      </div>
    );
  }

  if (!crop) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-xl shadow p-8 text-center max-w-sm w-full">
          <p className="text-gray-500 mb-4">Crop not found.</p>
          <Link href="/marketplace" className="text-green-600 hover:underline">
            ← Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

  const totalPreview = (Number(quantity || 0) * crop.price_per_unit).toFixed(2);

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="max-w-xl mx-auto space-y-6">
        <Link href="/marketplace" className="text-green-600 hover:underline text-sm inline-block">
          ← Back to Marketplace
        </Link>

        {/* Crop & Farmer Contact Info */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-7">
          {crop.image_url && <img src={crop.image_url} alt={crop.crop_name} className="mb-6 h-56 w-full rounded-2xl object-cover" />}
          <div className="flex items-start justify-between gap-4 mb-3">
            <div>
              <h1 className="text-2xl font-bold text-gray-800">{crop.crop_name}</h1>
              {crop.variety && <p className="text-xs text-gray-500 mt-0.5">Variety: {crop.variety}</p>}
            </div>
            <span className="bg-green-50 text-green-700 font-semibold px-3 py-1 rounded-lg text-sm">
              Rs. {crop.price_per_unit}/{crop.quantity_unit}
            </span>
          </div>

          <p className="text-sm text-gray-600 mb-4">
            Available: <strong>{crop.quantity} {crop.quantity_unit}</strong> • Location: <strong>{crop.location}</strong>
            {crop.harvest_date ? ` • Harvested: ${crop.harvest_date}` : ''}
          </p>

          {crop.description && <p className="text-gray-600 text-sm mb-5">{crop.description}</p>}

          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
              Farmer Contact Details
            </p>
            <p className="text-sm font-semibold text-gray-800">
              {farmer?.full_name || 'Farmer'}{farmer?.farm_name ? ` — ${farmer.farm_name}` : ''}
            </p>
            <p className="text-sm text-green-700 font-medium mt-1">
              📞 {farmer?.phone || 'Not provided'}
            </p>
            {farmer?.email && <p className="text-xs text-gray-500 mt-0.5">✉️ {farmer.email}</p>}
          </div>
        </div>

        {/* Place Order Form */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-7">
          <h2 className="text-lg font-bold text-gray-800 mb-1">Place Order</h2>
          <p className="text-xs text-gray-500 mb-4">Order this crop directly from the farmer.</p>

          {!isLoggedIn ? (
            <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm text-yellow-800">
              Please{' '}
              <Link href="/login" className="font-semibold underline">
                login
              </Link>{' '}
              to place an order.
            </div>
          ) : (
            <form onSubmit={handleOrder} className="flex flex-col gap-3.5">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Quantity ({crop.quantity_unit}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={crop.quantity}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
                <p className="text-xs text-gray-500 mt-1">Estimated Total: <strong>Rs. {totalPreview}</strong></p>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Delivery Address *</label>
                <input
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="123 Main Street, Kandy"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Contact Number *</label>
                <input
                  type="tel"
                  required
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="0771234567"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Contact Message</label>
                <textarea
                  rows={2}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder="Preferred delivery time or message for the farmer..."
                />
              </div>

              {msg && (
                <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                  {msg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="bg-green-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-60"
              >
                {submitting ? 'Placing Order…' : 'Place Order'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
