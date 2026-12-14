import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Plus,
  ShoppingCart,
  Trash2,
  ArrowRightCircle,
} from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import type { DailySaleSession } from '../types';

interface DepartureItemDraft {
  item_name: string;
  starting_qty: string;
  unit_price: string;
}

const EMPTY_SALE_ITEM = (): DepartureItemDraft => ({
  item_name: '',
  starting_qty: '',
  unit_price: '900',
});

export function SalePage() {
  const [mode, setMode] = useState<'departure' | 'return'>('departure');
  const [sessions, setSessions] = useState<DailySaleSession[]>([]);
  const [knownNames, setKnownNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Step 1: Departure (Before going out)
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [departureItems, setDepartureItems] = useState<DepartureItemDraft[]>([EMPTY_SALE_ITEM()]);
  const [extraPackStart, setExtraPackStart] = useState('0');
  const [changeTaken, setChangeTaken] = useState('0');
  const [departureNote, setDepartureNote] = useState('');
  const [submittingDeparture, setSubmittingDeparture] = useState(false);

  // Step 2: Return (After returning)
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [cashReturned, setCashReturned] = useState('');
  const [extraPackLeft, setExtraPackLeft] = useState('');
  const [includeLeftovers, setIncludeLeftovers] = useState(false);
  const [endingQtyMap, setEndingQtyMap] = useState<Record<number, string>>({});
  const [returnNote, setReturnNote] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  async function loadData(preferredSessionId?: number) {
    try {
      const [sRes, namesRes] = await Promise.all([
        apiRequest<{ sessions: DailySaleSession[] }>('/api/daily-sales'),
        apiRequest<{ names: string[] }>('/api/items/names'),
      ]);
      setSessions(sRes.sessions);
      setKnownNames(namesRes.names);

      const target =
        (preferredSessionId && sRes.sessions.find((s) => s.id === preferredSessionId)) ||
        sRes.sessions.find((s) => s.status === 'out') ||
        sRes.sessions[0];

      if (target) {
        selectSessionForReturn(target);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load daily sales');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectSessionForReturn(session: DailySaleSession) {
    setSelectedSessionId(String(session.id));
    setCashReturned(session.cash_returned !== null ? String(session.cash_returned) : '');
    setExtraPackLeft(session.extra_pack_left !== null ? String(session.extra_pack_left) : '');
    setReturnNote(session.note || '');
    const hasLeft = session.items.some((i) => i.ending_qty !== null);
    setIncludeLeftovers(hasLeft);
    const map: Record<number, string> = {};
    for (const item of session.items) {
      map[item.id] = item.ending_qty !== null ? String(item.ending_qty) : '';
    }
    setEndingQtyMap(map);
  }

  function updateDepartureItem(idx: number, patch: Partial<DepartureItemDraft>) {
    setDepartureItems((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  async function handleSaveDeparture(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmittingDeparture(true);
    try {
      const res = await apiRequest<{ session: DailySaleSession }>('/api/daily-sales', {
        method: 'POST',
        body: JSON.stringify({
          sale_date: saleDate,
          extra_pack_start: Number(extraPackStart || 0),
          change_taken: Number(changeTaken || 0),
          note: departureNote,
          items: departureItems.map((i) => ({
            item_name: i.item_name.trim(),
            starting_qty: Number(i.starting_qty),
            unit_price: Number(i.unit_price || 900),
          })),
        }),
      });
      setSuccess(`Recorded departure for ${res.session.sale_date}. Ready to record return when back!`);
      setDepartureItems([EMPTY_SALE_ITEM()]);
      setExtraPackStart('0');
      setChangeTaken('0');
      setDepartureNote('');
      await loadData(res.session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save departure');
    } finally {
      setSubmittingDeparture(false);
    }
  }

  const selectedSession = sessions.find((s) => String(s.id) === selectedSessionId) ?? null;

  // Live Cash Match preview when optional leftovers are enabled
  const cashReturnedNum = Number(cashReturned) || 0;
  let previewItemSales = 0;
  let allOptionalFilled = false;
  if (selectedSession && includeLeftovers) {
    allOptionalFilled = selectedSession.items.every((item) => {
      const val = endingQtyMap[item.id];
      return val !== undefined && val.trim() !== '' && Number.isFinite(Number(val));
    });
    for (const item of selectedSession.items) {
      const val = endingQtyMap[item.id];
      if (val !== undefined && val.trim() !== '' && Number.isFinite(Number(val))) {
        const soldQty = item.starting_qty - Number(val);
        previewItemSales += soldQty * item.unit_price;
      }
    }
  }
  const expectedTotalCash = selectedSession
    ? previewItemSales + selectedSession.change_taken
    : 0;
  const cashDiff = cashReturnedNum - expectedTotalCash;

  async function handleSaveReturn(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSession) return;
    setError('');
    setSuccess('');
    setSubmittingReturn(true);
    try {
      const itemsPayload = includeLeftovers
        ? selectedSession.items
            .filter((i) => {
              const v = endingQtyMap[i.id];
              return v !== undefined && v.trim() !== '';
            })
            .map((i) => ({
              id: i.id,
              ending_qty: Number(endingQtyMap[i.id]),
            }))
        : [];

      const res = await apiRequest<{ session: DailySaleSession }>(
        `/api/daily-sales/${selectedSession.id}/return`,
        {
          method: 'POST',
          body: JSON.stringify({
            cash_returned: Number(cashReturned),
            extra_pack_left: extraPackLeft.trim() === '' ? null : Number(extraPackLeft),
            items: itemsPayload,
            note: returnNote,
          }),
        }
      );

      setSuccess(
        `Saved return for ${res.session.sale_date} · Total Cash Returned: ${formatMoney(
          res.session.cash_returned ?? 0
        )} MMK (Net Sales: ${formatMoney(res.session.net_sales_revenue)} MMK).`
      );
      await loadData(res.session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save return');
    } finally {
      setSubmittingReturn(false);
    }
  }

  async function handleDeleteSession(session: DailySaleSession) {
    if (!window.confirm(`${session.sale_date} ရက်နေ့ အရောင်းစာရင်းကို ဖျက်မှာ သေချာပါသလား?`)) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/api/daily-sales/${session.id}`, { method: 'DELETE' });
      setSuccess(`Deleted sale session (${session.sale_date}).`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete session');
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <ShoppingCart className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">နေ့စဉ် အရောင်းစာရင်း (Daily Sale)</h2>
            <p className="text-sm font-semibold text-zinc-950">
              အရောင်းမထွက်ခင် (လက်ကျန်ပစ္စည်း၊ ဈေးနှုန်း Default 900 MMK၊ Extra Pack၊ အကြွေ) နှင့် အရောင်းပြန်လာချိန် (Cash နှင့် Optional လက်ကျန်စစ်ဆေးခြင်း)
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

      <datalist id="sale-item-names">
        {knownNames.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <div className="grid grid-cols-2 gap-3 max-w-xl">
        <button
          type="button"
          onClick={() => setMode('departure')}
          className={`rounded-xl border-2 border-zinc-950 py-3 px-4 text-sm font-black uppercase cursor-pointer transition ${
            mode === 'departure'
              ? 'bg-red-600 text-yellow-50 shadow-[3px_3px_0px_0px_#09090b]'
              : 'bg-yellow-50 text-zinc-950 hover:bg-yellow-200'
          }`}
        >
          1. Before Sale (အရောင်းမထွက်ခင်)
        </button>
        <button
          type="button"
          onClick={() => setMode('return')}
          className={`rounded-xl border-2 border-zinc-950 py-3 px-4 text-sm font-black uppercase cursor-pointer transition ${
            mode === 'return'
              ? 'bg-red-600 text-yellow-50 shadow-[3px_3px_0px_0px_#09090b]'
              : 'bg-yellow-50 text-zinc-950 hover:bg-yellow-200'
          }`}
        >
          2. After Return (အရောင်းပြန်လာချိန်)
        </button>
      </div>

      {mode === 'departure' ? (
        <form
          onSubmit={handleSaveDeparture}
          className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-6 shadow-[4px_4px_0px_0px_#09090b] space-y-5"
        >
          <div className="w-full sm:w-64">
            <label className="mb-1 block text-xs font-black uppercase text-red-700">
              Sale Date *
            </label>
            <input
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div className="space-y-3">
            {departureItems.map((item, idx) => (
              <div
                key={idx}
                className="grid gap-3 rounded-xl border-2 border-red-600 bg-yellow-100/70 p-4 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-5">
                  <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                    Item Name *
                  </label>
                  <input
                    type="text"
                    list="sale-item-names"
                    value={item.item_name}
                    onChange={(e) => updateDepartureItem(idx, { item_name: e.target.value })}
                    placeholder="e.g. နေကြာစေ့"
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-black uppercase text-red-700">
                    Current Item Left (Start Qty) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={item.starting_qty}
                    onChange={(e) => updateDepartureItem(idx, { starting_qty: e.target.value })}
                    placeholder="e.g. 50"
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-black uppercase text-red-700">
                    Price / Unit (MMK) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={item.unit_price}
                    onChange={(e) => updateDepartureItem(idx, { unit_price: e.target.value })}
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>

                <div className="sm:col-span-1 flex justify-end">
                  {departureItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDepartureItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded-lg border-2 border-zinc-950 bg-red-600 p-2 text-yellow-50 hover:bg-red-700 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-3 rounded-xl border-2 border-zinc-950 bg-yellow-100/70 p-4">
            <div>
              <label className="mb-1 block text-xs font-black uppercase text-red-700">
                Extra Pack (Total Count) *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={extraPackStart}
                onChange={(e) => setExtraPackStart(e.target.value)}
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-black uppercase text-red-700">
                Change Taken (ပြန်အမ်းရန် အကြွေ) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={changeTaken}
                onChange={(e) => setChangeTaken(e.target.value)}
                required
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                Note (Optional)
              </label>
              <input
                type="text"
                value={departureNote}
                onChange={(e) => setDepartureNote(e.target.value)}
                placeholder="Remark"
                className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDepartureItems((prev) => [...prev, EMPTY_SALE_ITEM()])}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-950 bg-yellow-200 px-4 py-2.5 text-xs font-black uppercase text-zinc-950 hover:bg-yellow-300 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Item
              </button>
            </div>
            <button
              type="submit"
              disabled={submittingDeparture}
              className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              {submittingDeparture ? 'Saving...' : 'Save Departure (အရောင်းထွက်မည်)'}
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleSaveReturn}
          className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-6 shadow-[4px_4px_0px_0px_#09090b] space-y-5"
        >
          <div>
            <label className="mb-1 block text-xs font-black uppercase text-red-700">
              Select Sale Session (Date) *
            </label>
            <select
              value={selectedSessionId}
              onChange={(e) => {
                const found = sessions.find((s) => String(s.id) === e.target.value);
                if (found) selectSessionForReturn(found);
              }}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="">-- Select a Daily Sale Session --</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.sale_date} · {s.items.length} item(s) · Change: {formatMoney(s.change_taken)} ·{' '}
                  [{s.status === 'out' ? 'OPEN / OUT' : 'RETURNED'}]
                </option>
              ))}
            </select>
          </div>

          {selectedSession && (
            <>
              <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100 p-4 text-xs font-bold space-y-1">
                <div>
                  Date: <span className="font-black">{selectedSession.sale_date}</span> · Change Taken:{' '}
                  <span className="font-black text-red-700">
                    {formatMoney(selectedSession.change_taken)} MMK
                  </span>{' '}
                  · Extra Pack Taken:{' '}
                  <span className="font-black">{selectedSession.extra_pack_start}</span>
                </div>
                <div>
                  Items Taken:{' '}
                  {selectedSession.items
                    .map((i) => `${i.item_name} (${i.starting_qty} × ${formatMoney(i.unit_price)})`)
                    .join(', ')}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-red-700">
                    Cash Returned (ပြန်ပါလာသော Cash) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={cashReturned}
                    onChange={(e) => setCashReturned(e.target.value)}
                    placeholder="Total cash in bag"
                    required
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                    Extra Pack Left (Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={extraPackLeft}
                    onChange={(e) => setExtraPackLeft(e.target.value)}
                    placeholder="Remaining extra packs"
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-zinc-950">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={returnNote}
                    onChange={(e) => setReturnNote(e.target.value)}
                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>

              <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100/80 p-3 flex flex-wrap items-center justify-between gap-2 text-sm font-black">
                <span>Net Sales Revenue (Cash Returned - Change):</span>
                <span className="text-red-700">
                  {formatMoney(cashReturnedNum - selectedSession.change_taken)} MMK
                </span>
              </div>

              <div className="rounded-xl border-2 border-red-600 bg-yellow-100/60 p-4 space-y-3">
                <label className="flex items-center gap-2 text-sm font-black text-red-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLeftovers}
                    onChange={(e) => setIncludeLeftovers(e.target.checked)}
                    className="h-4 w-4 accent-red-600"
                  />
                  Optional: Enter Remaining Items Now &amp; Check Cash Match (ပြန်ပိုလာသော လက်ကျန်ပစ္စည်းထည့်စစ်မည်)
                </label>

                {!includeLeftovers ? (
                  <p className="text-xs font-bold text-zinc-800">
                    Optional အပိုင်းကို ကျော်ထားပါက Cash ကို Database မှာ အရင်သိမ်းထားမည်ဖြစ်ပြီး နောက်မှ{' '}
                    <strong>Update Inventory</strong> page မှာ လက်ကျန်ပစ္စည်းများကို သွားထည့်နိုင်ပါသည်။
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                            <th className="py-2 pr-3">Item Name</th>
                            <th className="py-2 pr-3">Start Qty</th>
                            <th className="py-2 pr-3">Current Item Left</th>
                            <th className="py-2 pr-3">Sold Qty</th>
                            <th className="py-2">Sold Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-950/15 font-bold">
                          {selectedSession.items.map((item) => {
                            const leftVal = endingQtyMap[item.id] ?? '';
                            const hasVal = leftVal.trim() !== '' && Number.isFinite(Number(leftVal));
                            const soldQty = hasVal ? item.starting_qty - Number(leftVal) : 0;
                            const val = hasVal ? soldQty * item.unit_price : 0;
                            return (
                              <tr key={item.id}>
                                <td className="py-2 pr-3 font-black">{item.item_name}</td>
                                <td className="py-2 pr-3">{item.starting_qty}</td>
                                <td className="py-2 pr-3 w-40">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={leftVal}
                                    onChange={(e) =>
                                      setEndingQtyMap((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Left qty"
                                    className="w-full rounded-lg border-2 border-zinc-950 bg-white px-2.5 py-1 text-sm font-bold"
                                  />
                                </td>
                                <td className="py-2 pr-3 text-red-700">
                                  {hasVal ? soldQty : '-'}
                                </td>
                                <td className="py-2">
                                  {hasVal ? `${formatMoney(val)} MMK` : '-'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {allOptionalFilled && (
                      <div
                        className={`rounded-xl border-2 border-zinc-950 p-3 flex flex-wrap items-center justify-between gap-2 text-sm font-black ${
                          Math.abs(cashDiff) < 0.01
                            ? 'bg-yellow-200 text-zinc-950'
                            : 'bg-red-600 text-yellow-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {Math.abs(cashDiff) < 0.01 ? (
                            <CheckCircle2 className="h-5 w-5 text-zinc-950" />
                          ) : (
                            <AlertTriangle className="h-5 w-5 text-yellow-50" />
                          )}
                          <span>
                            Expected Total Cash (Sold Value + Change):{' '}
                            {formatMoney(expectedTotalCash)} MMK vs Returned Cash:{' '}
                            {formatMoney(cashReturnedNum)} MMK
                          </span>
                        </div>
                        <span>
                          {Math.abs(cashDiff) < 0.01
                            ? 'ကိုက်ညီပါတယ် ✅'
                            : `မကိုက်ညီပါ (${cashDiff > 0 ? '+' : ''}${formatMoney(cashDiff)} MMK)`}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submittingReturn}
                className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {submittingReturn ? 'Saving Return...' : 'Save Return Cash'}
              </button>
            </>
          )}
        </form>
      )}

      {/* Daily Sale Sessions History */}
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
        <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
          Daily Sale Sessions ({sessions.length})
        </h3>
        {loading ? (
          <p className="text-sm font-bold">Loading sessions...</p>
        ) : sessions.length === 0 ? (
          <p className="text-sm font-bold text-zinc-800">No daily sale sessions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                  <th className="py-2 pr-3">Date / Status</th>
                  <th className="py-2 pr-3">Items</th>
                  <th className="py-2 pr-3">Extra Pack</th>
                  <th className="py-2 pr-3">Change</th>
                  <th className="py-2 pr-3">Cash Returned</th>
                  <th className="py-2 pr-3">Net Sales</th>
                  <th className="py-2 pr-3">Match</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-950/20 font-semibold">
                {sessions.map((s) => {
                  const diff =
                    s.cash_returned !== null && s.expected_total_cash !== null
                      ? s.cash_returned - s.expected_total_cash
                      : null;
                  return (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-black text-zinc-950">{s.sale_date}</div>
                        <span
                          className={`inline-block rounded-full border border-zinc-950 px-2 py-0.5 text-[10px] font-black uppercase ${
                            s.status === 'out'
                              ? 'bg-red-600 text-yellow-50'
                              : 'bg-yellow-200 text-zinc-950'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">
                        {s.items.map((i) => (
                          <div key={i.id}>
                            <strong>{i.item_name}</strong>: {i.starting_qty}
                            {i.ending_qty !== null ? ` → Left ${i.ending_qty} (Sold ${i.sold_qty})` : ''}
                          </div>
                        ))}
                      </td>
                      <td className="py-2.5 pr-3 text-xs">
                        Out: {s.extra_pack_start}
                        {s.extra_pack_left !== null ? ` / Left: ${s.extra_pack_left}` : ''}
                      </td>
                      <td className="py-2.5 pr-3">{formatMoney(s.change_taken)}</td>
                      <td className="py-2.5 pr-3 font-bold">
                        {s.cash_returned !== null ? formatMoney(s.cash_returned) : '-'}
                      </td>
                      <td className="py-2.5 pr-3 font-black text-red-700">
                        {s.status === 'returned' ? formatMoney(s.net_sales_revenue) : '-'}
                      </td>
                      <td className="py-2.5 pr-3 text-xs font-black">
                        {diff === null ? (
                          <span className="text-zinc-600">Pending Leftovers</span>
                        ) : Math.abs(diff) < 0.01 ? (
                          <span className="text-zinc-950">Match ✅</span>
                        ) : (
                          <span className="text-red-700">
                            {diff > 0 ? `+${formatMoney(diff)}` : formatMoney(diff)} ⚠️
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              selectSessionForReturn(s);
                              setMode('return');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-950 bg-yellow-200 px-2.5 py-1 text-xs font-extrabold text-zinc-950 hover:bg-yellow-300 cursor-pointer"
                          >
                            <ArrowRightCircle className="h-3.5 w-3.5" />
                            Return
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(s)}
                            className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-950 bg-red-600 px-2 py-1 text-xs font-extrabold text-yellow-50 hover:bg-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
