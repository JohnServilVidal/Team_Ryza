'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { createClient } from '@/utils/supabase/client';
import Link from 'next/link';
import { toast } from 'sonner';
import { useConfirm } from '@/app/components/NotifyProvider';
import { Search } from 'lucide-react';
import ProductForm, { ProductValues } from './_components/ProductForm';
import PriceHistoryModal from './_components/PriceHistoryModal';
import { fetchCurrentPrices } from '@/utils/currentPrices';



interface Product {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  is_deleted: boolean;
  stamp: string | null;
}

type Tab = 'active' | 'inactive' | 'all';

const LOW_STOCK = 10;

const friendlyError = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action..'
    : code === '23505'
    ? 'That SKU already exists (it may belong to a deleted product).'
    : message;

export default function InventoryPage() {
  const supabase = useMemo(() => createClient(), []);
  const confirm = useConfirm();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyFor, setHistoryFor] = useState<Product | null>(null);
  const [currentPrices, setCurrentPrices] = useState<Record<string, number>>({});

  // Filters
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in' | 'low' | 'out'>('all');
  const [tab, setTab] = useState<Tab>('active');

  // Rights ng naka-login na user
  const [role, setRole] = useState<string | null>(null);
  const [rights, setRights] = useState<string[]>([]);
  const [email, setEmail] = useState('system');

  const isAdmin = role === 'admin' || role === 'super_admin';
  const can = (code: string) => isAdmin || rights.includes(code);

  const stamp = (action: string) => `${action} ${email} ${new Date().toLocaleString()}`;

  // Staff: active lang ang kukunin. Admin: lahat, tapos i-filter ng tab.
  const fetchProducts = useCallback(
    async (admin: boolean) => {
      let q = supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false });
      if (!admin) q = q.eq('is_deleted', false);

      const { data, error } = await q;
      if (error) console.error('Error fetching products:', error);
      else setProducts((data as Product[]) ?? []);
      setLoading(false);
    },
    [supabase]
  );

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setEmail(user.email ?? 'system');

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      const { data: rows } = await supabase
        .from('user_rights')
        .select('right_code')
        .eq('user_id', user.id);

      const admin = ['admin', 'super_admin'].includes(profile?.role ?? '');
      setRights((rows ?? []).map((r) => r.right_code));
      setRole(profile?.role ?? 'staff');
      await fetchProducts(admin);
      setCurrentPrices(await fetchCurrentPrices(supabase));
    }
    init();
  }, [supabase, fetchProducts]);

  const handleSave = async (values: ProductValues) => {
    setSaving(true);

    const payload = {
      name: values.name,
      sku: values.sku,
      price: parseFloat(values.price),
      stock: parseInt(values.stock, 10),
    };

    if (editingProduct) {
      const { data, error } = await supabase
        .from('products')
        .update({ ...payload, stamp: stamp('EDIT') })
        .eq('id', editingProduct.id)
        .select();

      setSaving(false);
      if (error) return toast.error(friendlyError(error.message, error.code));
      if (!data || data.length === 0) {
        return toast.error('You do not have permission to edit this product..');
      }
      toast.success('Product updated successfully.');
    } else {
      const { error } = await supabase
        .from('products')
        .insert([{ ...payload, is_deleted: false, stamp: stamp('ADD') }]);

      setSaving(false);
      if (error) return toast.error(friendlyError(error.message, error.code));
      toast.success('Product added successfully.');
    }

    setIsAddOpen(false);
    setEditingProduct(null);
    fetchProducts(isAdmin);
  };

  // Walang .select() dito: kapag itinago ng RLS ang deleted rows sa staff,
  // magfa-fail ang RETURNING ng update. Kaya count ang gamit.
  const handleDeleteProduct = async (item: Product) => {
    const ok = await confirm({
      title: 'Delete product?',
      message: `Are you sure you want to delete "${item.name}"? An admin can restore it later.`,
    });
    if (!ok) return;

    const { error, count } = await supabase
      .from('products')
      .update({ is_deleted: true, stamp: stamp('DELETE') }, { count: 'exact' })
      .eq('id', item.id);

    if (error) return toast.error(friendlyError(error.message, error.code));
    if (!count) {
      return toast.error('You do not have permission to delete this product..');
    }
    toast.success(`"${item.name}" was deleted.`);
    fetchProducts(isAdmin);
  };

  const handleRestore = async (item: Product) => {
    const { error, count } = await supabase
      .from('products')
      .update({ is_deleted: false, stamp: stamp('RESTORE') }, { count: 'exact' })
      .eq('id', item.id);

    if (error) return toast.error(friendlyError(error.message, error.code));
    if (!count) {
      return toast.error('Only admin can restore products.');
    }
    toast.success(`"${item.name}" was restored.`);
    fetchProducts(isAdmin);
  };

  const counts = {
    active: products.filter((p) => !p.is_deleted).length,
    inactive: products.filter((p) => p.is_deleted).length,
    all: products.length,
  };

  const visible = products.filter((p) => {
    if (!isAdmin && p.is_deleted) return false;
    if (isAdmin) {
      if (tab === 'active' && p.is_deleted) return false;
      if (tab === 'inactive' && !p.is_deleted) return false;
    }

    if (stockFilter === 'out' && p.stock !== 0) return false;
    if (stockFilter === 'low' && !(p.stock > 0 && p.stock <= LOW_STOCK)) return false;
    if (stockFilter === 'in' && p.stock <= LOW_STOCK) return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.sku, String(p.price), String(p.stock)].some((v) =>
      (v ?? '').toLowerCase().includes(q)
    );
  });

  const colCount = isAdmin ? 7 : 5;

  return (
    <div className="min-h-screen bg-slate-950 text-white p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <Link href="/" className="text-sm text-blue-400 hover:underline">
              ← Back to Dashboard
            </Link>
            <h1 className="text-3xl font-bold mt-2">Inventory Management</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isAdmin && (
              <div className="flex rounded-lg border border-white/10 bg-slate-900 p-1 text-xs">
                {(['active', 'inactive', 'all'] as Tab[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`rounded-md px-3 py-1.5 font-semibold capitalize transition ${
                      tab === t
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t} ({counts[t]})
                  </button>
                ))}
              </div>
            )}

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
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-slate-400 uppercase text-xs">
              <tr>
                <th className="p-4">Name</th>
                <th className="p-4">SKU</th>
                <th className="p-4">Price</th>
                <th className="p-4">Stock</th>
                {isAdmin && <th className="p-4">Status</th>}
                {isAdmin && <th className="p-4">Stamp</th>}
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    Loading products...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    {products.length === 0
                      ? 'No products found.'
                      : 'No products match your search.'}
                  </td>
                </tr>
              ) : (
                visible.map((item) => (
                  <tr
                    key={item.id}
                    className={item.is_deleted ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'}
                  >
                    <td className="p-4 font-medium text-white">{item.name}</td>
                    <td className="p-4 text-slate-400">{item.sku}</td>
                    <td className="p-4 text-emerald-400 font-semibold">
                      ₱{(currentPrices[item.sku] ?? item.price).toFixed(2)}
                    </td>
                    <td className="p-4">{item.stock}</td>
                    {isAdmin && (
                      <td className="p-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            item.is_deleted
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {item.is_deleted ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-4 text-xs text-slate-500">{item.stamp || '—'}</td>
                    )}
                    <td className="p-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {item.is_deleted ? (
                          isAdmin && (
                            <button
                              onClick={() => handleRestore(item)}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition"
                            >
                              Restore
                            </button>
                          )
                        ) : (
                          <>
  <button
    onClick={() => setHistoryFor(item)}
    className="px-3 py-1 bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold rounded transition"
  >
    Prices
  </button>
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
</>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>



      <ProductForm
        key={`${isAddOpen}-${editingProduct?.id ?? 'new'}`}
        open={isAddOpen || !!editingProduct}
        editing={!!editingProduct}
        initial={
          editingProduct
            ? {
                name: editingProduct.name,
                sku: editingProduct.sku,
                price: String(editingProduct.price),
                stock: String(editingProduct.stock),
              }
            : { name: '', sku: '', price: '', stock: '' }
        }
        existingSkus={products
          .filter((p) => p.id !== editingProduct?.id)
          .map((p) => p.sku)}
        saving={saving}
        onSubmit={handleSave}
        onCancel={() => {
          setIsAddOpen(false);
          setEditingProduct(null);
        }}
      />
            {historyFor && (
        <PriceHistoryModal
          open
          prodcode={historyFor.sku}
          productName={historyFor.name}
          isAdmin={isAdmin}
          can={can}
          email={email}
          onClose={async () => {
           setHistoryFor(null);
            setCurrentPrices(await fetchCurrentPrices(supabase));
       }}
        />
      )}
    </div>
  );
}
