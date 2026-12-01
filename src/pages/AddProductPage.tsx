import React, { useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import type { Product } from '../types';

export function AddProductPage() {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('General');
  const [quantity, setQuantity] = useState('1');
  const [investment, setInvestment] = useState('0');
  const [salePrice, setSalePrice] = useState('0');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdProduct, setCreatedProduct] = useState<Product | null>(null);

  const qtyNum = Number(quantity) || 0;
  const invNum = Number(investment) || 0;
  const spNum = Number(salePrice) || 0;
  const unitCost = qtyNum > 0 ? invNum / qtyNum : invNum;
  const estimatedMargin = spNum - unitCost;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setCreatedProduct(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ product: Product }>('/api/products', {
        method: 'POST',
        body: JSON.stringify({
          name,
          sku,
          category,
          quantity: Number(quantity),
          investment: Number(investment),
          sale_price: Number(salePrice),
          date,
        }),
      });
      setCreatedProduct(res.product);
      setName('');
      setSku('');
      setQuantity('1');
      setInvestment('0');
      setSalePrice('0');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add product');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <PlusCircle className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">Add New Product to Inventory</h2>
            <p className="text-sm font-semibold text-zinc-950">
              Use Case 1 · Includes <span className="font-black text-red-700">Investment</span> &amp;{' '}
              <span className="font-black text-red-700">Sale Price</span>
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-zinc-950 bg-red-600 px-4 py-3 text-sm font-bold text-yellow-50">
          {error}
        </div>
      )}

      {createdProduct && (
        <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100 p-4 text-sm font-bold text-zinc-950">
          Added <span className="font-black text-red-700">{createdProduct.name}</span> ({createdProduct.sku})
          · Stock: {createdProduct.quantity} · Investment: {formatMoney(createdProduct.total_investment)} · Sale Price:{' '}
          {formatMoney(createdProduct.sale_price)}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-6 shadow-[4px_4px_0px_0px_#09090b] space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Product Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Coffee Pack"
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                SKU / Code (Optional)
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Initial Quantity *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Entry Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 rounded-xl border-2 border-red-600 bg-yellow-100 p-4">
            <div>
              <label className="mb-1 block text-xs font-black uppercase text-red-700">
                Investment (Total Cost) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={investment}
                onChange={(e) => setInvestment(e.target.value)}
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-black uppercase text-red-700">
                Sale Price (Per Unit) *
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

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Saving Product...' : 'Add New Product to Inventory'}
          </button>
        </form>

        <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b] space-y-4 self-start">
          <h3 className="border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
            Live Preview
          </h3>
          <div className="space-y-3 text-sm font-bold">
            <div className="flex justify-between">
              <span className="text-zinc-800">Quantity:</span>
              <span className="text-zinc-950">{qtyNum}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-800">Total Investment:</span>
              <span className="text-red-700">{formatMoney(invNum)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-800">Unit Cost:</span>
              <span className="text-zinc-950">{formatMoney(unitCost)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-800">Unit Sale Price:</span>
              <span className="text-red-700">{formatMoney(spNum)}</span>
            </div>
            <div className="border-t-2 border-zinc-950 pt-2 flex justify-between text-base font-black">
              <span>Est. Profit / Unit:</span>
              <span className={estimatedMargin >= 0 ? 'text-zinc-950' : 'text-red-700'}>
                {formatMoney(estimatedMargin)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
