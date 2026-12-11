'use client';

import { useEffect, useMemo, useState } from 'react';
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
  image_url: string | null;
}

interface CartLine extends CropListing { cartQuantity: number; }

export default function MarketplacePage() {
  const [crops, setCrops] = useState<CropListing[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  useEffect(() => {
    setIsLoggedIn(Boolean(localStorage.getItem('token')));
    fetch(`${API_URL}/api/farmers/marketplace`)
      .then((res) => res.json())
      .then((data) => { if (data.success) setCrops(data.crops || []); })
      .catch(() => {})
      .finally(() => setLoading(false));
    try { setCart(JSON.parse(localStorage.getItem('agri-cart') || '[]')); } catch { setCart([]); }
  }, []);

  useEffect(() => { localStorage.setItem('agri-cart', JSON.stringify(cart)); }, [cart]);

  const totalItems = cart.reduce((sum, item) => sum + item.cartQuantity, 0);
  const totalAmount = useMemo(() => cart.reduce((sum, item) => sum + item.cartQuantity * Number(item.price_per_unit), 0), [cart]);

  const addToCart = (crop: CropListing) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === crop.id);
      if (existing) return current.map((item) => item.id === crop.id ? { ...item, cartQuantity: Math.min(item.cartQuantity + 1, Number(item.quantity)) } : item);
      return [...current, { ...crop, cartQuantity: 1 }];
    });
    setCartOpen(true);
    setMessage(`${crop.crop_name} added to your cart.`);
  };

  const removeFromCart = (id: string) => setCart((current) => current.filter((item) => item.id !== id));
  const setQuantity = (id: string, quantity: number) => setCart((current) => current.map((item) => item.id === id ? { ...item, cartQuantity: Math.max(1, Math.min(quantity, Number(item.quantity))) } : item));

  const checkout = async (event: React.FormEvent) => {
    event.preventDefault();
    const token = localStorage.getItem('token');
    if (!token) { setMessage('Please login before checking out.'); return; }
    setSubmitting(true); setMessage('');
    try {
      for (const item of cart) {
        const response = await fetch(`${API_URL}/api/farmers/marketplace/orders`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ crop_listing_id: item.id, quantity: item.cartQuantity, delivery_address: deliveryAddress, contact_number: contactNumber, contact_message: contactMessage || null }),
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || 'Order failed');
      }
      setCart([]); setCheckoutOpen(false); setCartOpen(false); setDeliveryAddress(''); setContactNumber(''); setContactMessage(''); setMessage('Your order has been placed successfully.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to place order.'); }
    finally { setSubmitting(false); }
  };

  return <div className="min-h-screen bg-[#f5f7f2] text-slate-800">
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 md:px-8">
        <Link href="/" className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-600 text-xl text-white">A</span><span><span className="block text-lg font-bold tracking-tight text-slate-900">Agri<span className="text-emerald-600">Connect</span></span><span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-slate-400">Fresh from the farm</span></span></Link>
        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-500 md:flex"><Link href="/" className="hover:text-emerald-600">Home</Link><span className="text-emerald-600">Marketplace</span><span>How it works</span></nav>
        <div className="flex items-center gap-2"><Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Login</Link><button onClick={() => setCartOpen(true)} className="relative rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Cart {totalItems > 0 && <span className="ml-1 rounded-full bg-emerald-400 px-1.5 py-0.5 text-xs text-slate-900">{totalItems}</span>}</button></div>
      </div>
    </header>

    <main className="mx-auto max-w-7xl px-5 py-8 md:px-8 md:py-12">
      <section className="relative overflow-hidden rounded-3xl bg-emerald-950 px-6 py-10 text-white md:px-12 md:py-14"><div className="relative z-10 max-w-2xl"><span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">Farm-to-home marketplace</span><h1 className="mt-4 text-4xl font-bold leading-tight md:text-6xl">Good food starts with a good <span className="text-emerald-300">farmer.</span></h1><p className="mt-4 max-w-xl text-base leading-7 text-emerald-100/75">Shop fresh crops directly from local growers. Transparent prices, trusted farmers, and produce you can feel good about.</p></div><div className="absolute -right-10 -top-20 text-[220px] opacity-10">+</div><div className="absolute -bottom-20 right-20 h-56 w-56 rounded-full bg-lime-400/20 blur-3xl" /></section>
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-600">Shop fresh</p><h2 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Available today</h2><p className="mt-1 text-sm text-slate-500">Choose your produce and add it to the cart.</p></div><div className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-500">{loading ? 'Loading...' : `${crops.length} products listed`}</div></div>
      {message && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</div>}
      {loading ? <div className="grid gap-5 pt-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{[1, 2, 3, 4].map((item) => <div key={item} className="h-80 animate-pulse rounded-2xl bg-white" />)}</div> : crops.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-16 text-center text-sm text-slate-400">No crops are available in the marketplace yet.</div> : <div className="grid gap-5 pt-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{crops.map((crop, index) => <article key={crop.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl"><Link href={`/marketplace/${crop.id}`} className={`relative grid h-40 place-items-center overflow-hidden bg-gradient-to-br ${index % 3 === 0 ? 'from-lime-100 to-emerald-200' : index % 3 === 1 ? 'from-amber-100 to-orange-200' : 'from-sky-100 to-teal-200'}`}>{crop.image_url ? <img src={crop.image_url} alt={crop.crop_name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <span className="text-7xl font-bold text-emerald-700">{crop.crop_name.slice(0, 1)}</span>}</Link><div className="p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">{crop.category || 'Fresh produce'}</p><Link href={`/marketplace/${crop.id}`} className="mt-1 block text-lg font-bold text-slate-900 hover:text-emerald-700">{crop.crop_name}{crop.variety ? ` · ${crop.variety}` : ''}</Link></div><span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">{crop.quantity} {crop.quantity_unit}</span></div><p className="mt-3 min-h-10 text-sm leading-5 text-slate-500">{crop.description || `Freshly listed from ${crop.location}.`}</p><div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4"><div><p className="text-lg font-bold text-slate-900">LKR {Number(crop.price_per_unit).toLocaleString()}</p><p className="text-xs text-slate-400">per {crop.quantity_unit} · {crop.location}</p></div><button onClick={() => addToCart(crop)} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-600">Add to cart</button></div></div></article>)}</div>}
    </main>

    {cartOpen && <div className="fixed inset-0 z-40 bg-slate-950/40" onClick={() => setCartOpen(false)}><aside onClick={(event) => event.stopPropagation()} className="ml-auto flex h-full w-full max-w-md flex-col bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-slate-200 px-6 py-5"><div><h2 className="text-xl font-bold">Your cart</h2><p className="text-xs text-slate-500">{totalItems} item{totalItems === 1 ? '' : 's'}</p></div><button onClick={() => setCartOpen(false)} className="text-2xl text-slate-400">×</button></div><div className="flex-1 overflow-y-auto p-6">{cart.length === 0 ? <div className="py-20 text-center text-sm text-slate-400">Your cart is empty.</div> : <div className="space-y-4">{cart.map((item) => <div key={item.id} className="rounded-xl border border-slate-200 p-4"><div className="flex justify-between gap-3"><div><h3 className="font-semibold">{item.crop_name}</h3><p className="text-xs text-slate-500">LKR {Number(item.price_per_unit).toLocaleString()} / {item.quantity_unit}</p></div><button onClick={() => removeFromCart(item.id)} className="text-xs font-medium text-red-500">Remove</button></div><div className="mt-3 flex items-center justify-between"><div className="flex items-center gap-2"><button onClick={() => setQuantity(item.id, item.cartQuantity - 1)} className="h-7 w-7 rounded-md border">-</button><span className="w-8 text-center text-sm font-semibold">{item.cartQuantity}</span><button onClick={() => setQuantity(item.id, item.cartQuantity + 1)} className="h-7 w-7 rounded-md border">+</button><span className="text-xs text-slate-400">{item.quantity_unit}</span></div><span className="font-bold">LKR {(item.cartQuantity * Number(item.price_per_unit)).toLocaleString()}</span></div></div>)}</div>}</div>{cart.length > 0 && <div className="border-t border-slate-200 p-6"><div className="mb-4 flex justify-between text-lg font-bold"><span>Total</span><span>LKR {totalAmount.toLocaleString()}</span></div>{!checkoutOpen ? <button onClick={() => setCheckoutOpen(true)} className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white hover:bg-emerald-700">Checkout</button> : <form onSubmit={checkout} className="space-y-3"><input required value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} placeholder="Delivery address" className="w-full rounded-lg border px-3 py-2.5 text-sm" /><input required value={contactNumber} onChange={(event) => setContactNumber(event.target.value)} placeholder="Contact number" className="w-full rounded-lg border px-3 py-2.5 text-sm" /><textarea value={contactMessage} onChange={(event) => setContactMessage(event.target.value)} placeholder="Message (optional)" rows={2} className="w-full rounded-lg border px-3 py-2.5 text-sm" />{!isLoggedIn ? <Link href="/login" className="block w-full rounded-xl bg-slate-900 py-3 text-center text-sm font-semibold text-white">Login to checkout</Link> : <button disabled={submitting} className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white disabled:opacity-60">{submitting ? 'Placing order...' : 'Place order'}</button>}</form>}</div>}</aside></div>}
  </div>;
}
