import { useEffect, useState } from 'react';
import { Plus, Pencil, Archive, ArchiveRestore, Check, X } from 'lucide-react';
import Modal from '../../components/Modal';
import type { ProductCategoryRecord } from '../../api';

export default function CategoryManager({ onClose }: { onClose: () => void }) {
  const [categories, setCategories] = useState<ProductCategoryRecord[]>([]);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setCategories(await window.api.categories.list(true));
  }
  useEffect(() => { load(); }, []);

  async function handleAdd() {
    setError('');
    if (!newName.trim()) return;
    try {
      await window.api.categories.create(newName.trim());
      setNewName('');
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to add category.');
    }
  }

  async function handleSaveEdit(id: number) {
    setError('');
    try {
      await window.api.categories.update(id, editingName.trim());
      setEditingId(null);
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to update category.');
    }
  }

  async function toggleArchive(cat: ProductCategoryRecord) {
    await window.api.categories.archive(cat.id, !cat.is_archived);
    load();
  }

  return (
    <Modal title="Product Categories" onClose={onClose}>
      <div className="space-y-3">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="flex gap-2">
          <input
            className="input"
            placeholder="New category name…"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
          <button onClick={handleAdd} className="btn-primary px-3"><Plus size={16} /></button>
        </div>

        <div className="divide-y border rounded-lg max-h-72 overflow-y-auto">
          {categories.map((c) => (
            <div key={c.id} className="flex items-center justify-between px-3 py-2 text-sm">
              {editingId === c.id ? (
                <input
                  className="input py-1 mr-2"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  autoFocus
                />
              ) : (
                <span className={c.is_archived ? 'text-gray-400 line-through' : 'text-gray-800'}>{c.name}</span>
              )}
              <div className="flex items-center gap-2 text-gray-400">
                {editingId === c.id ? (
                  <>
                    <button onClick={() => handleSaveEdit(c.id)} className="hover:text-green-600"><Check size={15} /></button>
                    <button onClick={() => setEditingId(null)} className="hover:text-red-600"><X size={15} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => { setEditingId(c.id); setEditingName(c.name); }} className="hover:text-brand-600"><Pencil size={14} /></button>
                    <button onClick={() => toggleArchive(c)} className="hover:text-red-600">
                      {c.is_archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
        <button onClick={onClose} className="btn-secondary w-full">Done</button>
      </div>
    </Modal>
  );
}
