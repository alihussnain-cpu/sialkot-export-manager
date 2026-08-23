import { useEffect, useState } from 'react';
import { Plus, Search, History } from 'lucide-react';
import type { ProductRecord, InventorySummary } from '../../api';
import EmptyState from '../../components/EmptyState';
import MovementForm from './MovementForm';
import ProductInventoryProfile from './ProductInventoryProfile';

export default function InventoryList() {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stockStatus, setStockStatus] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [presetProductId, setPresetProductId] = useState<number | undefined>(undefined);
  const [profileId, setProfileId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    const [prods, summ] = await Promise.all([
      window.api.products.list({ search, stockStatus: stockStatus || undefined, status: 'active' }),
      window.api.inventory.summary(),
    ]);
    setProducts(prods);
    setSummary(summ);
    setLoading(false);
  }
  useEffect(() => { load(); }, [search, stockStatus]); // eslint-disable-line

  if (profileId !== null) {
    return <ProductInventoryProfile productId={profileId} onBack={() => { setProfileId(null); load(); }} />;
  }

  function stockBadge(p: ProductRecord) {
    if (p.current_stock <= 0) return <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700">Out of Stock</span>;
    if (p.current_stock <= p.minimum_stock) return <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">Low Stock</span>;
    return <span className="text-xs px-2 py-0.5 rounded-full bg-green-50 text-green-700">In Stock</span>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Inventory</h1>
          <p className="text-sm text-gray-500">Stock levels are calculated from the movement ledger — never typed in directly</p>
        </div>
        <button onClick={() => { setPresetProductId(undefined); setFormOpen(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Record Movement
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white border rounded-xl p-4">
            <div className="text-xs text-gray-500">In Stock</div>
            <div className="text-2xl font-bold text-green-600">{summary.in_stock_count}</div>
          </div>
          <div className="bg-white border rounded-xl p-4">
            <div className="text-xs text-gray-500">Low Stock</div>
            <div className="text-2xl font-bold text-amber-600">{summary.low_stock_count}</div>
          </div>
          <div className="bg-white border rounded-xl p-4">
            <div className="text-xs text-gray-500">Out of Stock</div>
            <div className="text-2xl font-bold text-red-600">{summary.out_of_stock_count}</div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search product, SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-40" value={stockStatus} onChange={(e) => setStockStatus(e.target.value)}>
          <option value="">All Stock Levels</option>
          <option value="in_stock">In Stock</option>
          <option value="low_stock">Low Stock</option>
          <option value="out_of_stock">Out of Stock</option>
        </select>
      </div>

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : products.length === 0 ? (
          <EmptyState title="No products yet" description="Add products first, then track their stock here." />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">SKU</th>
                <th className="text-left px-4 py-2.5">Product</th>
                <th className="text-right px-4 py-2.5">Current Stock</th>
                <th className="text-right px-4 py-2.5">Minimum Stock</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th className="text-right px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-mono text-xs text-gray-600">{p.sku}</td>
                  <td className="px-4 py-2.5 font-medium"><button className="hover:underline text-left" onClick={() => setProfileId(p.id)}>{p.product_name}</button></td>
                  <td className="px-4 py-2.5 text-right">{p.current_stock} {p.unit}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{p.minimum_stock} {p.unit}</td>
                  <td className="px-4 py-2.5">{stockBadge(p)}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-3 text-gray-400">
                      <button title="History" onClick={() => setProfileId(p.id)} className="hover:text-brand-600"><History size={15} /></button>
                      <button title="Record Movement" onClick={() => { setPresetProductId(p.id); setFormOpen(true); }} className="hover:text-brand-600"><Plus size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <MovementForm presetProductId={presetProductId} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load(); }} />
      )}
    </div>
  );
}
