import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import { StatCard } from '../components/StatCard';
import type { ProfitReport } from '../types';

export function CalculateProfitPage() {
  const [report, setReport] = useState<ProfitReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<ProfitReport>('/api/reports/profit')
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to calculate profit'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <Calculator className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">Calculate Profit</h2>
            <p className="text-sm font-semibold text-zinc-950">
              Use Case 5 · Revenue, Cost of Goods Sold (COGS), Home Money &amp; Net Profit Breakdown
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-zinc-950 bg-red-600 px-4 py-3 text-sm font-bold text-yellow-50">
          {error}
        </div>
      )}

      {loading || !report ? (
        <p className="text-sm font-bold">Calculating profit...</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Investment"
              value={formatMoney(report.summary.total_investment)}
              subtext="Capital invested in stock"
              accent="black"
            />
            <StatCard
              label="Gross Sales Revenue"
              value={formatMoney(report.summary.total_gross_revenue)}
              subtext={`${report.summary.total_units_sold} units sold`}
              accent="black"
            />
            <StatCard
              label="Gross Profit"
              value={formatMoney(report.summary.total_gross_profit)}
              subtext={`Sales - COGS (${formatMoney(report.summary.total_cogs)})`}
              accent="red"
            />
            <StatCard
              label="Net Profit (After Home Money)"
              value={formatMoney(report.summary.total_net_profit_after_home)}
              subtext={`Home Money: ${formatMoney(report.summary.total_home_money)}`}
              accent="red"
            />
          </div>

          <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
            <h3 className="mb-4 border-b-2 border-red-600 pb-2 text-lg font-black text-red-700">
              Per-Product Profit Breakdown
            </h3>
            {report.items.length === 0 ? (
              <p className="text-sm font-bold text-zinc-800">No products recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Sold Qty</th>
                      <th className="py-2 pr-3">Gross Revenue</th>
                      <th className="py-2 pr-3">COGS</th>
                      <th className="py-2 pr-3">Home Money</th>
                      <th className="py-2 pr-3">Gross Profit</th>
                      <th className="py-2">Net Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-950/20 font-semibold">
                    {report.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3 pr-3">
                          <div className="font-black text-zinc-950">{item.name}</div>
                          <div className="text-xs text-red-700">
                            {item.sku} · Stock: {item.current_stock}
                          </div>
                        </td>
                        <td className="py-3 pr-3">{item.units_sold}</td>
                        <td className="py-3 pr-3">{formatMoney(item.gross_revenue)}</td>
                        <td className="py-3 pr-3">{formatMoney(item.cogs)}</td>
                        <td className="py-3 pr-3 text-red-700">{formatMoney(item.total_home_money)}</td>
                        <td className="py-3 pr-3 font-bold">{formatMoney(item.gross_profit)}</td>
                        <td
                          className={`py-3 font-black ${
                            item.net_profit_after_home >= 0 ? 'text-zinc-950' : 'text-red-700'
                          }`}
                        >
                          {formatMoney(item.net_profit_after_home)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
