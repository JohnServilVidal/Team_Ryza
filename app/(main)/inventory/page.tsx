'use client';

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import Link from 'next/link';
import { toast } from 'sonner';
import { useConfirm } from '@/app/components/NotifyProvider';
import { Search } from 'lucide-react';

interface Product {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
}

export default function InventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const confirm = useConfirm();
  
  // Add Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'low' | 'out'>('all');


  // Edit Modal State
    // Edit Modal State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const supabase = createClient();

  // Rights ng naka-login na user
  const [role, setRole] = useState<string | null>(null);
  const [rights, setRights] = useState<string[]>([]);

  const fetchProducts = useCallback(async () => {
    const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
    if (error) console.error('Error fetching products:', error);
    else setProducts(data || []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    const loadInitialData = async () => {
      await fetchProducts();
    };
    loadInitialData();
  }, [fetchProducts]);


    useEffect(() => {
    async function loadRights() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      const { data: rows } = await supabase
        .from('user_rights')
        .select('right_code')
        .eq('user_id', user.id);

      setRights((rows ?? []).map((r) => r.right_code));
      setRole(profile?.role ?? 'staff');
    }
    loadRights();
  }, [supabase]);

  const isAdmin = role === 'admin' || role === 'super_admin';
  const can = (code: string) => isAdmin || rights.includes(code);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('products').insert([
      { name, sku, price: parseFloat(price), stock: parseInt(stock) }
    ]);

    if (error) {
      toast.error(friendlyError(error.message, error.code));
    } else {
      setName('');
      setSku('');
      setPrice('');
      setStock('');
      setIsAddOpen(false);
      fetchProducts();
    }
  };

    const handleUpdateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    const { data, error } = await supabase
      .from('products')
      .update({
        name: editingProduct.name,
        sku: editingProduct.sku,
        price: editingProduct.price,
        stock: editingProduct.stock,
      })
      .eq('id', editingProduct.id)
      .select();

    if (error) return toast.error(friendlyError(error.message, error.code));
    if (!data || data.length === 0) {
      return toast.error('You do not have permission to edit this product..');
    }

    setEditingProduct(null);
    toast.success('Product updated successfully.');
    fetchProducts();
  };


  const friendlyError = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action..'
    : message;

    const handleDeleteProduct = async (item: Product) => {
  const ok = await confirm({
    title: 'Delete product?',
    message: `Are you sure you want to delete "${item.name}"? This cannot be undone.`,
  });
  if (!ok) return;

  const { data, error } = await supabase
    .from('products')
    .delete()
    .eq('id', item.id)
    .select();

  if (error) return toast.error(friendlyError(error.message, error.code));
  if (!data || data.length === 0) {
    return toast.error('You do not have permission to delete this product..');
  }

  toast.success(`"${item.name}" was deleted.`);
  fetchProducts();
};

const LOW_STOCK = 10;

const visible = products.filter((p) => {
  if (stockFilter === 'out' && p.stock !== 0) return false;
  if (stockFilter === 'low' && !(p.stock > 0 && p.stock <= LOW_STOCK)) return false;
  if (stockFilter === 'in' && p.stock <= LOW_STOCK) return false;

  const q = search.trim().toLowerCase();
  if (!q) return true;
  return [p.name, p.sku, String(p.price), String(p.stock)]
    .some((v) => (v ?? '').toLowerCase().includes(q));
});

  return (
    <div className="min-h-screen bg-slate-950 text-white p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <Link href="/" className="text-sm text-blue-400 hover:underline">← Back to Dashboard</Link>
            <h1 className="text-3xl font-bold mt-2">Inventory Management</h1>
          </div>
              <div className="flex flex-wrap items-center gap-3">
  <select
    value={stockFilter}
    onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)}
    className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
  >
    <option value="all">All stock</option>
    <option value="in">In stock</option>
    <option value="low">Low stock (≤ {LOW_STOCK})</option>
    <option value="out">Out of stock</option>
  </select>

  <div className="relative">
    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
    <input
      value={search}
      onChange={(e) => setSearch(e.target.value)}
      placeholder="Search products..."
      className="w-56 rounded-lg border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
    />
  </div>

  {can('product.add') && (
    <button
      onClick={() => setIsAddOpen(true)}
      className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg font-semibold transition"
    >
      + Add Product
    </button>
  )}
</div>
        </div>

        {/* Product Table */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-slate-400 uppercase text-xs">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">SKU</th>
                <th className="p-4">Price</th>
                <th className="p-4">Stock</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500">Loading products...</td>
                </tr>
              ) : visible.length === 0 ? (
                  <tr>
                <td colSpan={5} className="p-4 text-center text-slate-500">
                  {products.length === 0 ? 'No products found.' : 'No products match your search.'}
               </td>
               </tr>
               ) : (
                visible.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/40">
                    <td className="p-4 font-medium text-white">{item.name}</td>
                    <td className="p-4 text-slate-400">{item.sku}</td>
                    <td className="p-4 text-emerald-400 font-semibold">₱{item.price.toFixed(2)}</td>
                    <td className="p-4">{item.stock}</td>
                                        <td className="p-4 text-right space-x-2">
                      {can('product.edit') && (
                        <button
                          onClick={() => setEditingProduct(item)}
                          className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold rounded transition"
                        >
                          Edit
                        </button>
                      )}
                      {can('product.delete') && (
                        <button
                          onClick={() => handleDeleteProduct(item)}
                          className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded transition"
                        >
                          Delete
                        </button>
                      )}
                      {!can('product.edit') && !can('product.delete') && (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Product Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center p-4">
          <form onSubmit={handleAddProduct} className="bg-slate-900 border border-slate-800 p-6 rounded-xl w-full max-w-md space-y-4 shadow-2xl">
            <h2 className="text-xl font-bold">Add New Product</h2>
            <input
              type="text"
              placeholder="Product Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
            />
            <input
              type="text"
              placeholder="SKU"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
            />
            <div className="grid grid-cols-2 gap-4">
              <input
                type="number"
                step="0.01"
                placeholder="Price"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              />
              <input
                type="number"
                placeholder="Stock"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-sm font-semibold rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-sm font-semibold rounded-lg"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex justify-center items-center p-4">
          <form onSubmit={handleUpdateProduct} className="bg-slate-900 border border-slate-800 p-6 rounded-xl w-full max-w-md space-y-4 shadow-2xl">
            <h2 className="text-xl font-bold">Edit Product</h2>
            <div>
              <label className="text-xs text-slate-400">Product Name</label>
              <input
                type="text"
                required
                value={editingProduct.name}
                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500 mt-1"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">SKU</label>
              <input
                type="text"
                required
                value={editingProduct.sku}
                onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500 mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-400">Price (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editingProduct.price}
                  onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500 mt-1"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Stock</label>
                <input
                  type="number"
                  required
                  value={editingProduct.stock}
                  onChange={(e) => setEditingProduct({ ...editingProduct, stock: parseInt(e.target.value) || 0 })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:border-blue-500 mt-1"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-sm font-semibold rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-sm font-semibold rounded-lg"
              >
                Update Product
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}