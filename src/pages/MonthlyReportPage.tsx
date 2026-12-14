import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import { StatCard } from '../components/StatCard';
import type { MonthlyReportResponse } from '../types';

export function MonthlyReportPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [report, setReport] = useState<MonthlyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest<MonthlyReportResponse>(`/api/reports/monthly?month=${encodeURIComponent(month)}`)
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load monthly report'))
      .finally(() => setLoading(false));
  }, [month]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <CalendarDays className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">Monthly Report (တစ်လစာ စာရင်းချုပ်)</h2>
            <p className="text-sm font-semibold text-zinc-950">
              တစ်လတာအတွင်း ပစ္စည်းတစ်မျိုးစီအလိုက် အဝယ်စုစုပေါင်းကုန်ကျငွေနှင့် ပြန်ရောင်းရငွေ စာရင်းချုပ်
            </p>
          </div>
        </div>
        <div>
          <label className="mr-2 text-xs font-black uppercase text-red-700">Select Month:</label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border-2 border-zinc-950 bg-white px-3 py-1.5 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-zinc-950 bg-red-600 px-4 py-3 text-sm font-bold text-yellow-50">
          {error}
        </div>
      )}

      {loading || !report ? (
        <p className="text-sm font-bold">Loading monthly report...</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Purchase Cost (အဝယ်)"
              value={`${formatMoney(report.summary.total_purchase_cost)} MMK`}
              subtext={`${formatMoney(report.summary.total_purchased_viss)} Viss (${report.summary.purchase_entries_count} entries)`}
              accent="black"
            />
            <StatCard
              label="Total Cash Returned"
              value={`${formatMoney(report.summary.total_cash_returned)} MMK`}
              subtext={`Change Float: ${formatMoney(report.summary.total_change_taken)} MMK`}
              accent="black"
            />
            <StatCard
              label="Net Sales Revenue (အရောင်း)"
              value={`${formatMoney(report.summary.total_net_sales_revenue)} MMK`}
              subtext={`Extra Packs: Out ${report.summary.total_extra_pack_start} / Left ${report.summary.total_extra_pack_left}`}
              accent="red"
            />
            <StatCard
              label="Monthly Net Balance (အရောင်း - အဝယ်)"
              value={`${formatMoney(report.summary.monthly_profit)} MMK`}
              subtext={
                report.summary.pending_leftover_sessions > 0
                  ? `${report.summary.pending_leftover_sessions} session(s) pending leftover update`
                  : 'All sessions updated'
              }
              accent="red"
            />
          </div>

          {/* Per-Item Monthly Summary */}
          <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
            <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
              ပစ္စည်းတစ်ခုစီအလိုက် တစ်လစာ စာရင်းချုပ် ({report.summary.month})
            </h3>
            {report.per_item.length === 0 ? (
              <p className="text-sm font-bold text-zinc-800">No purchase or sale records in this month.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                      <th className="py-2 pr-3">Item Name</th>
                      <th className="py-2 pr-3">Purchased (Viss)</th>
                      <th className="py-2 pr-3">Total Purchase Cost</th>
                      <th className="py-2 pr-3">Units Taken</th>
                      <th className="py-2 pr-3">Units Sold</th>
                      <th className="py-2 pr-3">Units Left</th>
                      <th className="py-2 pr-3">Sales Revenue</th>
                      <th className="py-2">Sales - Purchase</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-950/20 font-semibold">
                    {report.per_item.map((row) => (
                      <tr key={row.item_name}>
                        <td className="py-2.5 pr-3 font-black text-zinc-950">{row.item_name}</td>
                        <td className="py-2.5 pr-3">{formatMoney(row.purchased_viss)} Viss</td>
                        <td className="py-2.5 pr-3 font-bold text-red-700">
                          {formatMoney(row.total_purchase_cost)} MMK
                        </td>
                        <td className="py-2.5 pr-3">{formatMoney(row.units_taken)}</td>
                        <td className="py-2.5 pr-3">{formatMoney(row.units_sold)}</td>
                        <td className="py-2.5 pr-3">{formatMoney(row.units_left)}</td>
                        <td className="py-2.5 pr-3 font-bold">
                          {formatMoney(row.item_sales_revenue)} MMK
                        </td>
                        <td
                          className={`py-2.5 font-black ${
                            row.net_difference >= 0 ? 'text-zinc-950' : 'text-red-700'
                          }`}
                        >
                          {formatMoney(row.net_difference)} MMK
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Monthly Purchases */}
            <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
              <h3 className="mb-3 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
                Purchases in {report.summary.month} ({report.purchases.length})
              </h3>
              {report.purchases.length === 0 ? (
                <p className="text-sm font-bold text-zinc-800">No purchases in this month.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                        <th className="py-2 pr-2">Date</th>
                        <th className="py-2 pr-2">Item</th>
                        <th className="py-2 pr-2">Qty (Viss)</th>
                        <th className="py-2">Total Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-950/20 font-semibold">
                      {report.purchases.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 pr-2">{p.purchase_date}</td>
                          <td className="py-2 pr-2 font-black">{p.item_name}</td>
                          <td className="py-2 pr-2">{p.qty_viss} Viss</td>
                          <td className="py-2 font-bold text-red-700">{formatMoney(p.total_cost)} MMK</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Monthly Daily Sales */}
            <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
              <h3 className="mb-3 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
                Daily Sales in {report.summary.month} ({report.daily_sales.length})
              </h3>
              {report.daily_sales.length === 0 ? (
                <p className="text-sm font-bold text-zinc-800">No sales in this month.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                        <th className="py-2 pr-2">Date</th>
                        <th className="py-2 pr-2">Cash Returned</th>
                        <th className="py-2 pr-2">Change</th>
                        <th className="py-2 pr-2">Net Sales</th>
                        <th className="py-2">Extra Pack</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-950/20 font-semibold">
                      {report.daily_sales.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 pr-2 font-bold">{s.sale_date}</td>
                          <td className="py-2 pr-2">
                            {s.cash_returned !== null ? `${formatMoney(s.cash_returned)} MMK` : '-'}
                          </td>
                          <td className="py-2 pr-2">{formatMoney(s.change_taken)} MMK</td>
                          <td className="py-2 pr-2 font-black text-red-700">
                            {s.status === 'returned' ? `${formatMoney(s.net_sales_revenue)} MMK` : 'OUT'}
                          </td>
                          <td className="py-2 text-xs">
                            {s.extra_pack_start} / {s.extra_pack_left ?? '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
