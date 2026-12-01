import { useEffect, useState } from 'react';
import { PackageSearch, Search } from 'lucide-react';
import { apiRequest, formatDateTime, formatMoney } from '../api';
import { StatCard } from '../components/StatCard';
import type { Product } from '../types';

export function SeeInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ products: Product[] }>('/api/products')
      .then((res) => setProducts(res.products))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load inventory'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = products.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  const totalUnits = products.reduce((sum, p) => sum + p.quantity, 0);
  const totalInvestment = products.reduce((sum, p) => sum + p.total_investment, 0);
  const stockValueAtSale = products.reduce((sum, p) => sum + p.quantity * p.sale_price, 0);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <div className="flex items-center gap-3">
          <PackageSearch className="h-7 w-7 text-red-700" />
          <div>
            <h2 className="text-2xl font-black text-red-700">See Inventory</h2>
            <p className="text-sm font-semibold text-zinc-950">
              Use Case 4 · Includes <span className="font-black text-red-700">Input Product</span> overview &amp; stock lookup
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
        <StatCard label="Input Products" value={products.length} accent="black" />
        <StatCard label="Total Units In Stock" value={totalUnits} accent="red" />
        <StatCard label="Total Investment" value={formatMoney(totalInvestment)} accent="black" />
        <StatCard label="Est. Stock Sale Value" value={formatMoney(stockValueAtSale)} accent="red" />
      </div>

      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b] space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-black text-red-700">Input Products List</h3>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-700" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, SKU, category..."
              className="w-full rounded-lg border-2 border-zinc-950 bg-white py-2 pl-9 pr-3 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <p className="text-sm font-bold">Loading inventory...</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm font-bold text-zinc-800">
            No products found. Add one from the "Add New Product" page.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">In Stock</th>
                  <th className="py-2 pr-3">Unit Cost</th>
                  <th className="py-2 pr-3">Total Investment</th>
                  <th className="py-2 pr-3">Sale Price</th>
                  <th className="py-2">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-950/20 font-semibold">
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-3">
                      <div className="font-black text-zinc-950">{p.name}</div>
                      <div className="text-xs font-bold text-red-700">{p.sku}</div>
                    </td>
                    <td className="py-3 pr-3">{p.category}</td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-block rounded-lg border border-zinc-950 px-2.5 py-0.5 text-xs font-black ${
                          p.quantity <= 5 ? 'bg-red-600 text-yellow-50' : 'bg-yellow-200 text-zinc-950'
                        }`}
                      >
                        {p.quantity}
                      </span>
                    </td>
                    <td className="py-3 pr-3">{formatMoney(p.investment_unit_cost)}</td>
                    <td className="py-3 pr-3 font-bold">{formatMoney(p.total_investment)}</td>
                    <td className="py-3 pr-3 font-black text-red-700">{formatMoney(p.sale_price)}</td>
                    <td className="py-3 text-xs">{formatDateTime(p.updated_at)}</td>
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
