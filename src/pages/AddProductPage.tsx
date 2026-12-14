import React, { useEffect, useState } from 'react';
import { Pencil, Plus, PlusCircle, Trash2, X } from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import type { PurchaseRecord } from '../types';

interface PurchaseRowDraft {
  item_name: string;
  price_per_viss: string;
  qty_viss: string;
  note: string;
}

const EMPTY_ROW = (): PurchaseRowDraft => ({
  item_name: '',
  price_per_viss: '',
  qty_viss: '1',
  note: '',
});

export function AddProductPage() {
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<PurchaseRowDraft[]>([EMPTY_ROW()]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [knownNames, setKnownNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Edit modal
  const [editing, setEditing] = useState<PurchaseRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  async function loadData() {
    try {
      const [pRes, namesRes] = await Promise.all([
        apiRequest<{ purchases: PurchaseRecord[] }>('/api/purchases'),
        apiRequest<{ names: string[] }>('/api/items/names'),
      ]);
      setPurchases(pRes.purchases);
      setKnownNames(namesRes.names);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function updateRow(idx: number, patch: Partial<PurchaseRowDraft>) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setRows((prev) => [...prev, EMPTY_ROW()]);
  }

  function removeRow(idx: number) {
    setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  }

  const draftTotalCost = rows.reduce((sum, r) => {
    const p = Number(r.price_per_viss) || 0;
    const q = Number(r.qty_viss) || 0;
    return sum + p * q;
  }, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const payload = {
        purchase_date: purchaseDate,
        items: rows.map((r) => ({
          item_name: r.item_name.trim(),
          price_per_viss: Number(r.price_per_viss),
          qty_viss: Number(r.qty_viss),
          note: r.note.trim(),
        })),
      };
      const res = await apiRequest<{ purchases: PurchaseRecord[] }>('/api/purchases', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSuccess(
        `Saved ${res.purchases.length} purchase item(s) for ${purchaseDate} (Total: ${formatMoney(
          res.purchases.reduce((s, x) => s + x.total_cost, 0)
        )} MMK).`
      );
      setRows([EMPTY_ROW()]);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save purchase');
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(p: PurchaseRecord) {
    setEditing(p);
    setEditDate(p.purchase_date);
    setEditName(p.item_name);
    setEditPrice(String(p.price_per_viss));
    setEditQty(String(p.qty_viss));
    setEditNote(p.note);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError('');
    setSuccess('');
    setSavingEdit(true);
    try {
      const res = await apiRequest<{ purchase: PurchaseRecord }>(`/api/purchases/${editing.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          purchase_date: editDate,
          item_name: editName.trim(),
          price_per_viss: Number(editPrice),
          qty_viss: Number(editQty),
          note: editNote.trim(),
        }),
      });
      setPurchases((prev) => prev.map((x) => (x.id === editing.id ? res.purchase : x)));
      setSuccess(`Updated "${res.purchase.item_name}" (${res.purchase.qty_viss} Viss).`);
      setEditing(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update purchase');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(p: PurchaseRecord) {
    if (!window.confirm(`"${p.item_name}" (${p.purchase_date}) ကို ဖျက်မှာ သေချာပါသလား?`)) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/api/purchases/${p.id}`, { method: 'DELETE' });
      setPurchases((prev) => prev.filter((x) => x.id !== p.id));
      setSuccess(`Deleted "${p.item_name}" (${p.purchase_date}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete purchase');
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <PlusCircle className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">ပစ္စည်းအဝယ်စာရင်း (Purchase)</h2>
            <p className="text-sm font-semibold text-zinc-950">
              တူညီသောရက်တစ်ရက်တွင် ပစ္စည်းအမျိုးအစား တစ်ခုထက်ပို၍ ထည့်သွင်းနိုင်ပါသည် · Price = 1 Viss ဈေး, Qty = ပိဿာချိန် (ဥပမာ 0.5, 1, 2.5)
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

      <datalist id="purchase-item-names">
        {knownNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-6 shadow-[4px_4px_0px_0px_#09090b] space-y-5"
      >
        <div className="w-full sm:w-64">
          <label className="mb-1 block text-xs font-black uppercase text-red-700">
            Purchase Date *
          </label>
          <input
            type="date"
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
            required
            className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
          />
        </div>

        <div className="space-y-3">
          {rows.map((row, idx) => {
            const rowCost = (Number(row.price_per_viss) || 0) * (Number(row.qty_viss) || 0);
            return (
              <div
                key={idx}
                className="grid gap-3 rounded-xl border-2 border-red-600 bg-yellow-100/60 p-4 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                    Item Name *
                  </label>
                  <input
                    type="text"
                    list="purchase-item-names"
                    value={row.item_name}
                    onChange={(e) => updateRow(idx, { item_name: e.target.value })}
                    placeholder="e.g. နေကြာစေ့"
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-black uppercase text-red-700">
                    Price (1 Viss / MMK) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={row.price_per_viss}
                    onChange={(e) => updateRow(idx, { price_per_viss: e.target.value })}
                    placeholder="e.g. 28000"
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-black uppercase text-red-700">
                    Qty (Viss) *
                  </label>
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    value={row.qty_viss}
                    onChange={(e) => updateRow(idx, { qty_viss: e.target.value })}
                    placeholder="0.5, 1..."
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="text-[11px] font-bold uppercase text-zinc-700">Total Cost</div>
                  <div className="rounded-lg border-2 border-zinc-950 bg-yellow-50 px-3 py-2 text-sm font-black text-red-700">
                    {formatMoney(rowCost)}
                  </div>
                </div>

                <div className="sm:col-span-1 flex justify-end">
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRow(idx)}
                      className="rounded-lg border-2 border-zinc-950 bg-red-600 p-2 text-yellow-50 hover:bg-red-700 cursor-pointer"
                      aria-label="Remove item row"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 border-t-2 border-zinc-950 pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="text-base font-black text-zinc-950">
            Day Total Purchase Cost:{' '}
            <span className="text-red-700">{formatMoney(draftTotalCost)} MMK</span>
          </div>
          <div className="flex flex-col items-stretch sm:items-end gap-2.5">
            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-950 bg-yellow-200 px-4 py-2 text-xs font-black uppercase text-zinc-950 hover:bg-yellow-300 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl border-2 border-zinc-950 bg-red-600 px-6 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Purchase Entries'}
            </button>
          </div>
        </div>
      </form>

      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
        <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
          Purchase History ({purchases.length})
        </h3>
        {loading ? (
          <p className="text-sm font-bold">Loading purchases...</p>
        ) : purchases.length === 0 ? (
          <p className="text-sm font-bold text-zinc-800">No purchase entries recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Item Name</th>
                  <th className="py-2 pr-3">Price (1 Viss)</th>
                  <th className="py-2 pr-3">Qty (Viss)</th>
                  <th className="py-2 pr-3">Total Cost</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-950/20 font-semibold">
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-bold">{p.purchase_date}</td>
                    <td className="py-2.5 pr-3 font-black text-zinc-950">{p.item_name}</td>
                    <td className="py-2.5 pr-3">{formatMoney(p.price_per_viss)} MMK</td>
                    <td className="py-2.5 pr-3 font-bold">{p.qty_viss} Viss</td>
                    <td className="py-2.5 pr-3 font-black text-red-700">
                      {formatMoney(p.total_cost)} MMK
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-950 bg-yellow-200 px-2.5 py-1 text-xs font-extrabold text-zinc-950 hover:bg-yellow-300 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-950 bg-red-600 px-2.5 py-1 text-xs font-extrabold text-yellow-50 hover:bg-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border-4 border-zinc-950 bg-yellow-50 p-6 shadow-[8px_8px_0px_0px_#dc2626] space-y-4">
            <div className="flex items-center justify-between border-b-2 border-red-600 pb-3">
              <h3 className="text-xl font-black text-red-700">Edit Purchase Entry</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border-2 border-zinc-950 bg-red-600 p-1.5 text-yellow-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                    Item Name *
                  </label>
                  <input
                    type="text"
                    list="purchase-item-names"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-red-700">
                    Price (1 Viss) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-red-700">
                    Qty (Viss) *
                  </label>
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100 p-3 flex justify-between text-sm font-black">
                <span>Updated Total Cost:</span>
                <span className="text-red-700">
                  {formatMoney((Number(editPrice) || 0) * (Number(editQty) || 0))} MMK
                </span>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border-2 border-zinc-950 bg-yellow-100 px-4 py-2 text-sm font-black cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-xl border-2 border-zinc-950 bg-red-600 px-5 py-2 text-sm font-black uppercase text-yellow-50 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
