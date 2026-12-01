import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import { StatCard } from '../components/StatCard';
import type { YearlyReport } from '../types';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function YearlyReportPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(String(currentYear));
  const [report, setReport] = useState<YearlyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiRequest<YearlyReport>(`/api/reports/yearly?year=${encodeURIComponent(year)}`)
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load yearly report'))
      .finally(() => setLoading(false));
  }, [year]);

  const maxRevenue = report
    ? Math.max(1, ...report.months.map((m) => m.gross_revenue))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">Yearly Report</h2>
            <p className="text-sm font-semibold text-zinc-950">
              Use Case 7 · 12-Month Performance, Investment, Home Money &amp; Profit Summary
            </p>
          </div>
        </div>
        <div>
          <label className="mr-2 text-xs font-black uppercase text-red-700">Year:</label>
          <input
            type="number"
            min="2000"
            max="2100"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="w-28 rounded-lg border-2 border-zinc-950 bg-white px-3 py-1.5 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-zinc-950 bg-red-600 px-4 py-3 text-sm font-bold text-yellow-50">
          {error}
        </div>
      )}

      {loading || !report ? (
        <p className="text-sm font-bold">Loading yearly report...</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={`${report.summary.year} Gross Sales`}
              value={formatMoney(report.summary.gross_revenue)}
              subtext={`${report.summary.units_sold} units sold`}
              accent="black"
            />
            <StatCard
              label="Total Investment Added"
              value={formatMoney(report.summary.investment_added)}
              subtext={`${report.summary.units_added} units added`}
              accent="black"
            />
            <StatCard
              label="Total Home Money"
              value={formatMoney(report.summary.home_money)}
              subtext={`Net Sales: ${formatMoney(report.summary.net_sales)}`}
              accent="red"
            />
            <StatCard
              label={`${report.summary.year} Profit`}
              value={formatMoney(report.summary.profit)}
              subtext={`COGS: ${formatMoney(report.summary.cogs)}`}
              accent="red"
            />
          </div>

          <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
            <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
              Monthly Breakdown ({report.summary.year})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                    <th className="py-2 pr-3">Month</th>
                    <th className="py-2 pr-3">Revenue Bar</th>
                    <th className="py-2 pr-3">Units Sold</th>
                    <th className="py-2 pr-3">Gross Sales</th>
                    <th className="py-2 pr-3">Home Money</th>
                    <th className="py-2 pr-3">Added Inv.</th>
                    <th className="py-2">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-950/20 font-semibold">
                  {report.months.map((m, idx) => {
                    const pct = Math.round((m.gross_revenue / maxRevenue) * 100);
                    return (
                      <tr key={m.month}>
                        <td className="py-2.5 pr-3 font-black text-zinc-950">
                          {MONTH_NAMES[idx]}
                        </td>
                        <td className="py-2.5 pr-3 w-40">
                          <div className="h-3 w-full rounded-full border border-zinc-950 bg-yellow-100 overflow-hidden">
                            <div
                              className="h-full bg-red-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">{m.units_sold}</td>
                        <td className="py-2.5 pr-3">{formatMoney(m.gross_revenue)}</td>
                        <td className="py-2.5 pr-3 text-red-700">{formatMoney(m.home_money)}</td>
                        <td className="py-2.5 pr-3">{formatMoney(m.investment_added)}</td>
                        <td
                          className={`py-2.5 font-black ${
                            m.profit >= 0 ? 'text-zinc-950' : 'text-red-700'
                          }`}
                        >
                          {formatMoney(m.profit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
