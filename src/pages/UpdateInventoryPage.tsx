import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2, UserCheck } from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import { useAuth } from '../context/AuthContext';
import type { DailySaleSession, InventoryUpdateRecord } from '../types';

interface UpdateItemDraft {
  item_name: string;
  current_left: string;
}

const EMPTY_ROW = (): UpdateItemDraft => ({
  item_name: '',
  current_left: '',
});

function currentLocalDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function currentLocalTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function UpdateInventoryPage() {
  const { user } = useAuth();
  const [updateDate, setUpdateDate] = useState(currentLocalDate);
  const [updateTime, setUpdateTime] = useState(currentLocalTime);
  const [updaterName, setUpdaterName] = useState(() => user?.full_name || user?.username || '');
  const [linkedSaleId, setLinkedSaleId] = useState('');
  const [rows, setRows] = useState<UpdateItemDraft[]>([EMPTY_ROW()]);
  const [extraPackLeft, setExtraPackLeft] = useState('0');
  const [note, setNote] = useState('');

  const [sessions, setSessions] = useState<DailySaleSession[]>([]);
  const [updates, setUpdates] = useState<InventoryUpdateRecord[]>([]);
  const [knownNames, setKnownNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!updaterName && user) {
      setUpdaterName(user.full_name || user.username);
    }
  }, [user, updaterName]);

  async function loadData() {
    try {
      const [uRes, sRes, nRes] = await Promise.all([
        apiRequest<{ updates: InventoryUpdateRecord[] }>('/api/inventory/updates'),
        apiRequest<{ sessions: DailySaleSession[] }>('/api/daily-sales'),
        apiRequest<{ names: string[] }>('/api/items/names'),
      ]);
      setUpdates(Array.isArray(uRes?.updates) ? uRes.updates : []);
      setSessions(Array.isArray(sRes?.sessions) ? sRes.sessions : []);
      setKnownNames(Array.isArray(nRes?.names) ? nRes.names : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory updates');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleSelectSession(sessionIdStr: string) {
    setLinkedSaleId(sessionIdStr);
    if (!sessionIdStr) return;
    const found = sessions.find((s) => String(s.id) === sessionIdStr);
    if (found && found.items.length > 0) {
      setRows(
        found.items.map((item) => ({
          item_name: item.item_name,
          current_left: item.ending_qty !== null ? String(item.ending_qty) : '',
        }))
      );
      if (found.extra_pack_left !== null) {
        setExtraPackLeft(String(found.extra_pack_left));
      }
    }
  }

  function updateRow(idx: number, patch: Partial<UpdateItemDraft>) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ update: InventoryUpdateRecord }>('/api/inventory/updates', {
        method: 'POST',
        body: JSON.stringify({
          update_date: updateDate,
          update_time: updateTime,
          updater_name: updaterName.trim() || user?.full_name || user?.username || 'Staff',
          extra_pack_left: Number(extraPackLeft || 0),
          daily_sale_id: linkedSaleId || null,
          note: note.trim(),
          items: rows.map((r) => ({
            item_name: r.item_name.trim(),
            current_left: Number(r.current_left),
          })),
        }),
      });
      setSuccess(
        `Saved inventory update (${res.update.update_date} ${res.update.update_time}) by ${res.update.updater_name} (@${res.update.updater_username}).`
      );
      setRows([EMPTY_ROW()]);
      setExtraPackLeft('0');
      setLinkedSaleId('');
      setNote('');
      setUpdateDate(currentLocalDate());
      setUpdateTime(currentLocalTime());
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save inventory update');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(record: InventoryUpdateRecord) {
    if (
      !window.confirm(
        `${record.update_date} ${record.update_time} Inventory Update ကို ဖျက်မှာ သေချာပါသလား?`
      )
    ) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/api/inventory/updates/${record.id}`, { method: 'DELETE' });
      setUpdates((prev) => prev.filter((u) => u.id !== record.id));
      setSuccess(`Deleted update record (${record.update_date} ${record.update_time}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete update record');
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <RefreshCw className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">Update Inventory (လက်ကျန်ပစ္စည်း Update)</h2>
            <p className="text-sm font-semibold text-zinc-950">
              မည်သည့်အချိန်မဆို Date, Time နှင့် Updater Info တို့ဖြင့် ပစ္စည်းလက်ကျန် (Current Item Left) နှင့် Extra Pack များကို မှတ်တမ်းတင် သိမ်းဆည်းနိုင်ပါသည်။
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

      <datalist id="update-item-names">
        {knownNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-6 shadow-[4px_4px_0px_0px_#09090b] space-y-5"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-black uppercase text-red-700">
              Update Date *
            </label>
            <input
              type="date"
              value={updateDate}
              onChange={(e) => setUpdateDate(e.target.value)}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-black uppercase text-red-700">
              Update Time *
            </label>
            <input
              type="time"
              value={updateTime}
              onChange={(e) => setUpdateTime(e.target.value)}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-black uppercase text-red-700">
              Updater Info *
            </label>
            <div className="relative">
              <UserCheck className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-700" />
              <input
                type="text"
                value={updaterName}
                onChange={(e) => setUpdaterName(e.target.value)}
                placeholder="Updater name"
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white py-2 pl-9 pr-3 text-sm font-bold"
              />
            </div>
            {user && (
              <p className="mt-1 text-[11px] font-bold text-zinc-700">
                Logged in as @{user.username} ({user.role.toUpperCase()})
              </p>
            )}
          </div>
        </div>

        {sessions.length > 0 && (
          <div>
            <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
              Link to Daily Sale Session (Optional)
            </label>
            <select
              value={linkedSaleId}
              onChange={(e) => handleSelectSession(e.target.value)}
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="">-- Standalone Update (Do not link to a sale session) --</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sale_date} · {s.items.map((i) => i.item_name).join(', ')} (
                  {s.leftovers_recorded ? 'Updated' : 'Pending'})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-3">
          <label className="block text-xs font-black uppercase text-red-700">
            Items &amp; Current Item Left *
          </label>

          {rows.map((row, idx) => (
            <div
              key={idx}
              className="grid gap-3 rounded-xl border-2 border-red-600 bg-yellow-100/70 p-4 sm:grid-cols-12 sm:items-end"
            >
              <div className="sm:col-span-6">
                <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                  Item Name *
                </label>
                <input
                  type="text"
                  list="update-item-names"
                  value={row.item_name}
                  onChange={(e) => updateRow(idx, { item_name: e.target.value })}
                  placeholder="e.g. နေကြာစေ့"
                  required
                  className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="mb-1 block text-xs font-black uppercase text-red-700">
                  Current Item Left *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={row.current_left}
                  onChange={(e) => updateRow(idx, { current_left: e.target.value })}
                  placeholder="Remaining qty"
                  required
                  className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                />
              </div>

              <div className="sm:col-span-1 flex justify-end">
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg border-2 border-zinc-950 bg-red-600 p-2 text-yellow-50 hover:bg-red-700 cursor-pointer"
                    aria-label="Remove item row"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-black uppercase text-red-700">
              Extra Pack Left (Total Count)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={extraPackLeft}
              onChange={(e) => setExtraPackLeft(e.target.value)}
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
              Note (Optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Remark"
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, EMPTY_ROW()])}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-950 bg-yellow-200 px-4 py-2.5 text-xs font-black uppercase text-zinc-950 hover:bg-yellow-300 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Saving...' : 'Save Inventory Update'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
        <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
          Inventory Update History ({updates.length})
        </h3>
        {loading ? (
          <p className="text-sm font-bold">Loading update history...</p>
        ) : updates.length === 0 ? (
          <p className="text-sm font-bold text-zinc-800">No inventory updates saved yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                  <th className="py-2 pr-3">Date &amp; Time</th>
                  <th className="py-2 pr-3">Updater Info</th>
                  <th className="py-2 pr-3">Items (Current Left)</th>
                  <th className="py-2 pr-3">Extra Pack Left</th>
                  <th className="py-2 pr-3">Note</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-950/20 font-semibold">
                {updates.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-black text-zinc-950">{u.update_date}</div>
                      <div className="text-xs font-bold text-red-700">{u.update_time}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-black text-zinc-950">{u.updater_name}</div>
                      <div className="text-xs text-red-700">@{u.updater_username}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      {u.items.map((item) => (
                        <div key={item.id}>
                          <strong>{item.item_name}</strong>: {formatMoney(item.current_left)}
                        </div>
                      ))}
                    </td>
                    <td className="py-2.5 pr-3 font-bold">{u.extra_pack_left}</td>
                    <td className="py-2.5 pr-3 text-xs">
                      {u.linked_sale_date ? `Linked: ${u.linked_sale_date}` : ''}
                      {u.linked_sale_date && u.note ? ' · ' : ''}
                      {u.note || (!u.linked_sale_date ? '-' : '')}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(u)}
                        className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-950 bg-red-600 px-2.5 py-1 text-xs font-extrabold text-yellow-50 hover:bg-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
