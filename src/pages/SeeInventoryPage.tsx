import { useEffect, useState } from 'react';
import { Clock, PackageSearch, Search, UserCheck } from 'lucide-react';
import { apiRequest, formatMoney } from '../api';
import { StatCard } from '../components/StatCard';
import type { InventorySummaryResponse } from '../types';

export function SeeInventoryPage() {
  const [data, setData] = useState<InventorySummaryResponse | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<InventorySummaryResponse>('/api/inventory/summary')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load inventory'))
      .finally(() => setLoading(false));
  }, []);

  const items = data?.items ?? [];
  const filtered = items.filter((item) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return item.item_name.toLowerCase().includes(q);
  });

  const totalPurchasedViss = items.reduce((s, i) => s + i.total_purchased_viss, 0);
  const totalPurchaseCost = items.reduce((s, i) => s + i.total_purchase_cost, 0);
  const totalUnitsSold = items.reduce((s, i) => s + i.total_units_sold, 0);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <PackageSearch className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">See Inventory (ပစ္စည်းစာရင်းနှင့် လက်ကျန်)</h2>
            <p className="text-sm font-semibold text-zinc-950">
              ပစ္စည်းတစ်မျိုးချင်းစီ၏ ဝယ်ယူထားသော ပိဿာချိန်၊ ကုန်ကျငွေ၊ ရောင်းထွက်အရေအတွက်နှင့် Extra Pack စုစုပေါင်း
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-zinc-950 bg-red-600 px-4 py-3 text-sm font-bold text-yellow-50">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Distinct Items" value={items.length} accent="black" />
        <StatCard label="Total Purchased (Viss)" value={formatMoney(totalPurchasedViss)} accent="red" />
        <StatCard
          label="Total Purchase Cost"
          value={`${formatMoney(totalPurchaseCost)} MMK`}
          accent="black"
        />
        <StatCard
          label="Extra Packs (Out / Left)"
          value={`${data?.extra_pack_summary.total_extra_pack_start ?? 0} / ${
            data?.extra_pack_summary.total_extra_pack_left ?? 0
          }`}
          subtext={`Total Units Sold: ${formatMoney(totalUnitsSold)}`}
          accent="red"
        />
      </div>

      {/* Latest Update Inventory Record */}
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-red-600 pb-2">
          <h3 className="text-lg font-black text-red-700">
            Latest Update Inventory (နောက်ဆုံး Update လုပ်ခဲ့သည့်စာရင်း)
          </h3>
          {data?.latest_inventory_update && (
            <div className="flex flex-wrap items-center gap-3 text-xs font-extrabold">
              <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-950 bg-yellow-200 px-2.5 py-1 text-zinc-950">
                <Clock className="h-3.5 w-3.5 text-red-700" />
                {data.latest_inventory_update.update_date} · {data.latest_inventory_update.update_time}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-950 bg-red-600 px-2.5 py-1 text-yellow-50">
                <UserCheck className="h-3.5 w-3.5" />
                {data.latest_inventory_update.updater_name} (@{data.latest_inventory_update.updater_username})
              </span>
            </div>
          )}
        </div>

        {loading ? (
          <p className="text-sm font-bold">Loading latest update...</p>
        ) : !data?.latest_inventory_update ? (
          <p className="text-sm font-bold text-zinc-800">
            Update Inventory မှတ်တမ်း မရှိသေးပါ။
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {data.latest_inventory_update.items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border-2 border-zinc-950 bg-yellow-100 px-3.5 py-2 text-sm font-bold"
                >
                  <span className="font-black text-zinc-950">{item.item_name}:</span>{' '}
                  <span className="font-black text-red-700">{formatMoney(item.current_left)}</span>{' '}
                  <span className="text-xs text-zinc-700">Left</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-bold text-zinc-800">
              <span>
                Extra Pack Left:{' '}
                <strong className="text-red-700">
                  {data.latest_inventory_update.extra_pack_left}
                </strong>
              </span>
              {data.latest_inventory_update.linked_sale_date && (
                <span>
                  Linked Sale Date: <strong>{data.latest_inventory_update.linked_sale_date}</strong>
                </span>
              )}
              {data.latest_inventory_update.note && (
                <span>
                  Note: <strong>{data.latest_inventory_update.note}</strong>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-black text-red-700">Items Overview</h3>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-700" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search item name..."
              className="w-full rounded-lg border-2 border-zinc-950 bg-white py-2 pl-9 pr-3 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <p className="text-sm font-bold">Loading inventory...</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm font-bold text-zinc-800">
            No items recorded yet. Add purchases on the "Purchase" page.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                  <th className="py-2 pr-3">Item Name</th>
                  <th className="py-2 pr-3">Purchased (Viss)</th>
                  <th className="py-2 pr-3">Avg Price / Viss</th>
                  <th className="py-2 pr-3">Total Purchase Cost</th>
                  <th className="py-2 pr-3">Units Taken / Sold</th>
                  <th className="py-2 pr-3">Latest Item Left</th>
                  <th className="py-2">Itemized Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-950/20 font-semibold">
                {filtered.map((item) => (
                  <tr key={item.item_name}>
                    <td className="py-3 pr-3">
                      <div className="font-black text-zinc-950">{item.item_name}</div>
                      <div className="text-xs text-zinc-700">
                        Last Buy: {item.last_purchase_date ?? '-'} · Last Sale: {item.last_sale_date ?? '-'}
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-bold">{formatMoney(item.total_purchased_viss)} Viss</td>
                    <td className="py-3 pr-3">{formatMoney(item.avg_price_per_viss)} MMK</td>
                    <td className="py-3 pr-3 font-black text-red-700">
                      {formatMoney(item.total_purchase_cost)} MMK
                    </td>
                    <td className="py-3 pr-3">
                      {formatMoney(item.total_units_taken)} / {formatMoney(item.total_units_sold)}
                    </td>
                    <td className="py-3 pr-3">
                      {item.latest_units_left !== null ? (
                        <span className="inline-block rounded-lg border border-zinc-950 bg-yellow-200 px-2 py-0.5 text-xs font-black">
                          {formatMoney(item.latest_units_left)}
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-600">-</span>
                      )}
                    </td>
                    <td className="py-3 font-black text-zinc-950">
                      {formatMoney(item.total_item_sales_revenue)} MMK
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
