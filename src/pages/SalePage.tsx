import React, { useEffect, useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import { apiRequest, formatDateTime, formatMoney } from '../api';
import type { Product, SaleRecord } from '../types';

export function SalePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [salePrice, setSalePrice] = useState('0');
  const [homeMoney, setHomeMoney] = useState('0');
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadData() {
    try {
      const [prodRes, salesRes] = await Promise.all([
        apiRequest<{ products: Product[] }>('/api/products'),
        apiRequest<{ sales: SaleRecord[] }>('/api/sales'),
      ]);
      setProducts(prodRes.products);
      setSales(salesRes.sales);
      if (!productId && prodRes.products.length > 0) {
        const first = prodRes.products[0];
        setProductId(String(first.id));
        setSalePrice(String(first.sale_price));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sales data');
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedProduct = products.find((p) => String(p.id) === productId);
  const qtyNum = Number(quantity) || 0;
  const priceNum = Number(salePrice) || 0;
  const homeNum = Number(homeMoney) || 0;
  const subtotal = qtyNum * priceNum;
  const total = subtotal - homeNum;

  function handleSelectProduct(id: string) {
    setProductId(id);
    const prod = products.find((p) => String(p.id) === id);
    if (prod) {
      setSalePrice(String(prod.sale_price));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await apiRequest<{ sale: SaleRecord }>('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          product_id: Number(productId),
          quantity: Number(quantity),
          sale_price: Number(salePrice),
          home_money: Number(homeMoney),
          sale_date: saleDate,
          note,
        }),
      });
      setSuccess('Sale recorded successfully!');
      setQuantity('1');
      setHomeMoney('0');
      setNote('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record sale');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <ShoppingCart className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">Sale</h2>
            <p className="text-sm font-semibold text-zinc-950">
              Use Case 2 · Includes <span className="font-black text-red-700">Home Money</span> &amp;{' '}
              <span className="font-black text-red-700">Total</span>
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-zinc-950 bg-red-600 px-4 py-3 text-sm font-bold text-yellow-50">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100 px-4 py-3 text-sm font-bold text-zinc-950">
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b] space-y-4 self-start"
        >
          <h3 className="border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
            New Sale Entry
          </h3>

          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Select Product *
            </label>
            <select
              value={productId}
              onChange={(e) => handleSelectProduct(e.target.value)}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            >
              <option value="">-- Choose Product --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Stock: {p.quantity}
                </option>
              ))}
            </select>
            {selectedProduct && (
              <p className="mt-1 text-xs font-bold text-red-700">
                Available Stock: {selectedProduct.quantity} · Default Sale Price:{' '}
                {formatMoney(selectedProduct.sale_price)}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Quantity *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Sale Price (Unit) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 rounded-xl border-2 border-red-600 bg-yellow-100 p-3">
            <div>
              <label className="mb-1 block text-xs font-black uppercase text-red-700">
                Home Money
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={homeMoney}
                onChange={(e) => setHomeMoney(e.target.value)}
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-black uppercase text-red-700">
                Sale Date
              </label>
              <input
                type="date"
                value={saleDate}
                onChange={(e) => setSaleDate(e.target.value)}
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Customer or remark"
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100 p-3 space-y-1 text-sm font-bold">
            <div className="flex justify-between">
              <span>Subtotal (Qty × Price):</span>
              <span>{formatMoney(subtotal)}</span>
            </div>
            <div className="flex justify-between text-red-700">
              <span>Home Money:</span>
              <span>- {formatMoney(homeNum)}</span>
            </div>
            <div className="flex justify-between border-t-2 border-zinc-950 pt-1 text-base font-black">
              <span>Total:</span>
              <span className="text-red-700">{formatMoney(total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !productId}
            className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Processing Sale...' : 'Confirm Sale'}
          </button>
        </form>

        <div className="lg:col-span-3 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
          <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
            Recent Sales ({sales.length})
          </h3>
          {sales.length === 0 ? (
            <p className="text-sm font-bold text-zinc-800">No sales recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Subtotal</th>
                    <th className="py-2 pr-3">Home Money</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-950/20 font-semibold">
                  {sales.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-black text-zinc-950">{s.product_name}</div>
                        <div className="text-xs text-red-700">{s.product_sku}</div>
                      </td>
                      <td className="py-2.5 pr-3">{s.quantity}</td>
                      <td className="py-2.5 pr-3">{formatMoney(s.subtotal)}</td>
                      <td className="py-2.5 pr-3 text-red-700">{formatMoney(s.home_money)}</td>
                      <td className="py-2.5 pr-3 font-black">{formatMoney(s.total)}</td>
                      <td className="py-2.5 text-xs">{formatDateTime(s.sale_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
