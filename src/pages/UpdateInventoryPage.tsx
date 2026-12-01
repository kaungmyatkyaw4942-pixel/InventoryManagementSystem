import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiRequest, formatDateTime, formatMoney } from '../api';
import type { InventoryMovement, Product } from '../types';

export function UpdateInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [productId, setProductId] = useState('');
  const [action, setAction] = useState<'added' | 'sold'>('added');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('0');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadData() {
    try {
      const [prodRes, movRes] = await Promise.all([
        apiRequest<{ products: Product[] }>('/api/products'),
        apiRequest<{ movements: InventoryMovement[] }>('/api/inventory/movements'),
      ]);
      setProducts(prodRes.products);
      setMovements(movRes.movements);
      if (!productId && prodRes.products.length > 0) {
        const first = prodRes.products[0];
        setProductId(String(first.id));
        setUnitPrice(String(action === 'added' ? first.investment_unit_cost : first.sale_price));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory data');
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function syncPriceForProduct(id: string, nextAction: 'added' | 'sold') {
    const prod = products.find((p) => String(p.id) === id);
    if (prod) {
      setUnitPrice(String(nextAction === 'added' ? prod.investment_unit_cost : prod.sale_price));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await apiRequest('/api/inventory/update', {
        method: 'POST',
        body: JSON.stringify({
          product_id: Number(productId),
          action,
          quantity: Number(quantity),
          unit_price: Number(unitPrice),
          date,
          note,
        }),
      });
      setSuccess(
        action === 'added'
          ? 'Inventory restocked (Added) successfully!'
          : 'Inventory updated (Sold + Sold Price) successfully!'
      );
      setQuantity('1');
      setNote('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update inventory');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <RefreshCw className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">Update Inventory</h2>
            <p className="text-sm font-semibold text-zinc-950">
              Use Case 3 · Extends <span className="font-black text-red-700">Added</span> &amp;{' '}
              <span className="font-black text-red-700">Sold (includes Sold Price)</span>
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
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setAction('added');
                syncPriceForProduct(productId, 'added');
              }}
              className={`rounded-xl border-2 border-zinc-950 py-2.5 text-sm font-black uppercase cursor-pointer transition ${
                action === 'added'
                  ? 'bg-red-600 text-yellow-50 shadow-[2px_2px_0px_0px_#09090b]'
                  : 'bg-yellow-100 text-zinc-950 hover:bg-yellow-100'
              }`}
            >
              Added (Restock)
            </button>
            <button
              type="button"
              onClick={() => {
                setAction('sold');
                syncPriceForProduct(productId, 'sold');
              }}
              className={`rounded-xl border-2 border-zinc-950 py-2.5 text-sm font-black uppercase cursor-pointer transition ${
                action === 'sold'
                  ? 'bg-red-600 text-yellow-50 shadow-[2px_2px_0px_0px_#09090b]'
                  : 'bg-yellow-100 text-zinc-950 hover:bg-yellow-100'
              }`}
            >
              Sold (Sold Price)
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Select Product *
            </label>
            <select
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                syncPriceForProduct(e.target.value, action);
              }}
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
              <label className="mb-1 block text-xs font-black uppercase text-red-700">
                {action === 'added' ? 'Unit Cost (Investment)' : 'Sold Price (Per Unit)'} *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
                Note
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reason / remark"
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100 p-3 flex justify-between text-sm font-black">
            <span>Total ({action === 'added' ? 'Added Cost' : 'Sold Amount'}):</span>
            <span className="text-red-700">
              {formatMoney((Number(quantity) || 0) * (Number(unitPrice) || 0))}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || !productId}
            className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? 'Updating...'
              : action === 'added'
              ? 'Update Inventory (Added)'
              : 'Update Inventory (Sold)'}
          </button>
        </form>

        <div className="lg:col-span-3 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
          <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
            Inventory Movement Log ({movements.length})
          </h3>
          {movements.length === 0 ? (
            <p className="text-sm font-bold text-zinc-800">No inventory movements yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Unit Price</th>
                    <th className="py-2 pr-3">Total</th>
                    <th className="py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-950/20 font-semibold">
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-black text-zinc-950">{m.product_name}</div>
                        <div className="text-xs text-zinc-800">{m.note}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-block rounded-full border border-zinc-950 px-2 py-0.5 text-xs font-black uppercase ${
                            m.movement_type === 'sold'
                              ? 'bg-red-600 text-yellow-50'
                              : 'bg-yellow-200 text-zinc-950'
                          }`}
                        >
                          {m.movement_type}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">{m.quantity}</td>
                      <td className="py-2.5 pr-3">{formatMoney(m.unit_price)}</td>
                      <td className="py-2.5 pr-3 font-black text-red-700">
                        {formatMoney(m.total_amount)}
                      </td>
                      <td className="py-2.5 text-xs">{formatDateTime(m.created_at)}</td>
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
