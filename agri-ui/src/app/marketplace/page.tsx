'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { API_URL } from '@/config';

interface CropListing {
  id: string;
  crop_name: string;
  category: string | null;
  variety: string | null;
  quantity: number;
  quantity_unit: string;
  price_per_unit: number;
  location: string;
  description: string | null;
}

export default function MarketplacePage() {
  const [crops, setCrops] = useState<CropListing[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_URL}/api/farmers/marketplace`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setCrops(data.crops || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="text-green-600 hover:underline text-sm">
            ← Back to Home
          </Link>
          <Link href="/login" className="text-green-600 hover:underline text-sm font-medium">
            Login / Dashboard
          </Link>
        </div>

        <h1 className="text-3xl font-bold text-gray-800 mb-2">Crop Marketplace</h1>
        <p className="text-gray-500 mb-8">Browse fresh produce directly from farmers.</p>

        {loading ? (
          <p className="text-sm text-gray-400">Loading crops…</p>
        ) : crops.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-sm text-gray-400">
            No crops available in the marketplace yet.
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {crops.map((crop) => (
              <Link key={crop.id} href={`/marketplace/${crop.id}`}>
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 hover:shadow-md transition-shadow cursor-pointer">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-800">
                        {crop.crop_name}
                        {crop.variety ? ` (${crop.variety})` : ''}
                      </h2>
                      <p className="text-gray-500 text-sm mt-1">
                        {crop.quantity} {crop.quantity_unit} available • {crop.location}
                      </p>
                      {crop.category && (
                        <span className="inline-block mt-2 text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                          {crop.category}
                        </span>
                      )}
                    </div>
                    <span className="bg-green-50 text-green-700 font-semibold px-3 py-1 rounded-lg text-sm whitespace-nowrap">
                      Rs. {crop.price_per_unit}/{crop.quantity_unit}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
