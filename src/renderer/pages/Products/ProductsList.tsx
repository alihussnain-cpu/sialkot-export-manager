import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Archive, ArchiveRestore, Tags } from 'lucide-react';
import type { ProductRecord, ProductCategoryRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { centsToDisplay } from '../../lib/money';
import ProductForm from './ProductForm';
import CategoryManager from './CategoryManager';

export default function ProductsList() {
  const [rows, setRows] = useState<ProductRecord[]>([]);
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [stockStatus, setStockStatus] = useState('');
  const [status, setStatus] = useState<'active' | 'archived' | 'all'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRecord | null>(null);
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<ProductRecord | null>(null);

  async function loadCategories() {
    setCategories(await window.api.categories.list());
  }

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await window.api.products.list({
        search,
        categoryId: categoryId ? Number(categoryId) : undefined,
        stockStatus: stockStatus || undefined,
        status,
      });
      setRows(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadCategories(); }, []);
  useEffect(() => { load(); }, [search, categoryId, stockStatus, status]); // eslint-disable-line

  async function handleArchiveConfirm() {
    if (!archiveTarget) return;
    try {
      await window.api.products.archive(archiveTarget.id, !archiveTarget.is_archived);
      setArchiveTarget(null);
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to update product.');
      setArchiveTarget(null);
    }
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
          <h1 className="text-xl font-bold">Products</h1>
          <p className="text-sm text-gray-500">Manage your product catalog, pricing and stock levels</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setCategoryManagerOpen(true)} className="btn-secondary flex items-center gap-2">
            <Tags size={16} /> Categories
          </button>
          <button onClick={() => { setEditing(null); setFormOpen(true); }} className="btn-primary flex items-center gap-2">
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-72" placeholder="Search product name, SKU, category…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-44" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="input w-40" value={stockStatus} onChange={(e) => setStockStatus(e.target.value)}>
          <option value="">All Stock Levels</option>
          <option value="in_stock">In Stock</option>
          <option value="low_stock">Low Stock</option>
          <option value="out_of_stock">Out of Stock</option>
        </select>
        <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value as any)}>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No products yet" description="Add your first product to start building your catalog." actionLabel="+ Add Product" onAction={() => { setEditing(null); setFormOpen(true); }} />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">SKU</th>
                <th className="text-left px-4 py-2.5">Product</th>
                <th className="text-left px-4 py-2.5">Category</th>
                <th className="text-left px-4 py-2.5">Unit</th>
                <th className="text-right px-4 py-2.5">Cost Price</th>
                <th className="text-right px-4 py-2.5">Selling Price</th>
                <th className="text-right px-4 py-2.5">Stock</th>
                <th className="text-left px-4 py-2.5">Supplier</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th className="text-right px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-mono text-xs text-gray-600">{p.sku}</td>
                  <td className="px-4 py-2.5 font-medium text-gray-800">{p.product_name}</td>
                  <td className="px-4 py-2.5">{p.category_name || '—'}</td>
                  <td className="px-4 py-2.5">{p.unit}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(p.cost_price_cents, p.currency)}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(p.selling_price_cents, p.currency)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <div>{p.current_stock} {p.unit}</div>
                    {stockBadge(p)}
                  </td>
                  <td className="px-4 py-2.5">{p.supplier_name || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${p.is_archived ? 'bg-gray-100 text-gray-500' : 'bg-green-50 text-green-700'}`}>
                      {p.is_archived ? 'Archived' : 'Active'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-2 text-gray-400">
                      <button title="Edit" onClick={() => { setEditing(p); setFormOpen(true); }} className="hover:text-brand-600"><Pencil size={15} /></button>
                      <button title={p.is_archived ? 'Restore' : 'Archive'} onClick={() => setArchiveTarget(p)} className="hover:text-red-600">
                        {p.is_archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <ProductForm
          initial={editing}
          categories={categories}
          onClose={() => setFormOpen(false)}
          onSaved={() => { setFormOpen(false); load(); }}
        />
      )}

      {categoryManagerOpen && (
        <CategoryManager onClose={() => { setCategoryManagerOpen(false); loadCategories(); load(); }} />
      )}

      {archiveTarget && (
        <ConfirmDialog
          title={archiveTarget.is_archived ? 'Restore Product' : 'Archive Product'}
          message={archiveTarget.is_archived
            ? `Restore "${archiveTarget.product_name}" to active products?`
            : `Are you sure you want to archive "${archiveTarget.product_name}"?`}
          confirmLabel={archiveTarget.is_archived ? 'Restore' : 'Archive'}
          danger={!archiveTarget.is_archived}
          onConfirm={handleArchiveConfirm}
          onCancel={() => setArchiveTarget(null)}
        />
      )}
    </div>
  );
}
