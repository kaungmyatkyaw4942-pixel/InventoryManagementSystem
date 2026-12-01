import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { apiRequest, formatDateTime, formatMoney } from '../api';
import { StatCard } from '../components/StatCard';
import type { MonthlyReport } from '../types';

export function MonthlyReportPage() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest<MonthlyReport>(`/api/reports/monthly?month=${encodeURIComponent(month)}`)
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
            <h2 className="text-2xl font-black text-red-700">Monthly Report</h2>
            <p className="text-sm font-semibold text-zinc-950">
              Use Case 6 · Monthly Sales, Added Stock, Home Money &amp; Profit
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
              label="Monthly Gross Sales"
              value={formatMoney(report.summary.total_gross_revenue)}
              subtext={`${report.summary.total_units_sold} units sold (${report.summary.total_sales_count} txns)`}
              accent="black"
            />
            <StatCard
              label="Monthly Home Money"
              value={formatMoney(report.summary.total_home_money)}
              subtext={`Net Sales: ${formatMoney(report.summary.total_net_sales)}`}
              accent="red"
            />
            <StatCard
              label="Stock Investment Added"
              value={formatMoney(report.summary.total_investment_added)}
              subtext={`${report.summary.total_units_added} units added`}
              accent="black"
            />
            <StatCard
              label="Monthly Est. Profit"
              value={formatMoney(report.summary.estimated_profit)}
              subtext={`COGS: ${formatMoney(report.summary.total_cogs)}`}
              accent="red"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
              <h3 className="mb-3 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
                Sales in {report.summary.month} ({report.sales.length})
              </h3>
              {report.sales.length === 0 ? (
                <p className="text-sm font-bold text-zinc-800">No sales in this month.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                        <th className="py-2 pr-2">Product</th>
                        <th className="py-2 pr-2">Qty</th>
                        <th className="py-2 pr-2">Subtotal</th>
                        <th className="py-2 pr-2">Home Money</th>
                        <th className="py-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-950/20 font-semibold">
                      {report.sales.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 pr-2 font-bold">{s.product_name}</td>
                          <td className="py-2 pr-2">{s.quantity}</td>
                          <td className="py-2 pr-2">{formatMoney(s.subtotal)}</td>
                          <td className="py-2 pr-2 text-red-700">{formatMoney(s.home_money)}</td>
                          <td className="py-2 text-xs">{formatDateTime(s.sale_date)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
              <h3 className="mb-3 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
                Inventory Added in {report.summary.month} ({report.added_movements.length})
              </h3>
              {report.added_movements.length === 0 ? (
                <p className="text-sm font-bold text-zinc-800">No stock additions in this month.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                        <th className="py-2 pr-2">Product</th>
                        <th className="py-2 pr-2">Type</th>
                        <th className="py-2 pr-2">Qty</th>
                        <th className="py-2 pr-2">Investment</th>
                        <th className="py-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-950/20 font-semibold">
                      {report.added_movements.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 pr-2 font-bold">{m.product_name}</td>
                          <td className="py-2 pr-2 uppercase text-xs font-black text-red-700">
                            {m.movement_type}
                          </td>
                          <td className="py-2 pr-2">{m.quantity}</td>
                          <td className="py-2 pr-2">{formatMoney(m.total_amount)}</td>
                          <td className="py-2 text-xs">{formatDateTime(m.created_at)}</td>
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
