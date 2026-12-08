'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { X } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { useConfirm } from '@/app/components/NotifyProvider'

type Line = {
  transno: string
  prodcode: string
  quantity: number
  price: number
  is_deleted: boolean
  stamp: string | null
}
type ProductOpt = { sku: string; name: string | null; is_deleted: boolean | null }

type Props = {
  transno: string
  salesdate: string
  isAdmin: boolean
  can: (code: string) => boolean
  email: string
  onClose: () => void
  onChanged: () => void
}

const money = (n: number) =>
  '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const friendly = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action.'
    : code === '23505'
    ? 'That product is already on this sale. Edit or restore the existing line.'
    : message

export default function SaleDetailsDialog({
  transno, salesdate, isAdmin, can, email, onClose, onChanged,
}: Props) {
  const supabase = useMemo(() => createClient(), [])
  const confirm = useConfirm()

  const [lines, setLines] = useState<Line[]>([])
  const [products, setProducts] = useState<ProductOpt[]>([])
  const [loading, setLoading] = useState(true)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Line | null>(null)
  const [prodcode, setProdcode] = useState('')
  const [qty, setQty] = useState('1')
  const [unitPrice, setUnitPrice] = useState<number | null>(null)
  const [errors, setErrors] = useState<{ prodcode?: string; qty?: string }>({})
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const [l, p] = await Promise.all([
      supabase
        .from('salesdetail')
        .select('transno, prodcode, quantity, price, is_deleted, stamp')
        .eq('transno', transno)
        .order('prodcode'),
      supabase.from('products').select('sku, name, is_deleted'),
    ])
    const err = l.error || p.error
    if (err) toast.error(friendly(err.message, err.code))
    setLines((l.data as Line[]) ?? [])
    setProducts((p.data as ProductOpt[]) ?? [])
    setLoading(false)
  }, [supabase, transno])

  useEffect(() => {
    async function init() {
      await load()
    }
    init()
  }, [load])

  const stamp = (a: string) => `${a} ${email} ${new Date().toLocaleString()}`.slice(0, 60)
  const nameOf = (code: string) => products.find((p) => p.sku === code)?.name ?? code
  const total = lines
    .filter((l) => !l.is_deleted)
    .reduce((s, l) => s + Number(l.quantity) * Number(l.price), 0)

  const takenCodes = lines.map((l) => l.prodcode)
  const choices = products.filter((p) => !p.is_deleted && !takenCodes.includes(p.sku))

  async function pickProduct(code: string) {
    setProdcode(code)
    setUnitPrice(null)
    if (!code) return
    const { data } = await supabase.rpc('price_as_of', { p_prodcode: code, p_date: salesdate })
    setUnitPrice(data === null || data === undefined ? null : Number(data))
  }

  function openAdd() {
    setEditing(null)
    setProdcode('')
    setQty('1')
    setUnitPrice(null)
    setErrors({})
    setFormOpen(true)
  }

  function openEdit(l: Line) {
    setEditing(l)
    setProdcode(l.prodcode)
    setQty(String(l.quantity))
    setUnitPrice(Number(l.price))
    setErrors({})
    setFormOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const n = Number(qty)
    const found: typeof errors = {}
    if (!editing && !prodcode) found.prodcode = 'Select a product.'
    if (!Number.isInteger(n) || n <= 0) found.qty = 'Quantity must be a whole number above 0.'
    if (!editing && prodcode && unitPrice === null)
      found.prodcode = 'No price found for this product as of the sales date.'
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    if (editing) {
      const { error, count } = await supabase
        .from('salesdetail')
        .update({ quantity: n, stamp: stamp('EDIT') }, { count: 'exact' })
        .eq('transno', transno)
        .eq('prodcode', editing.prodcode)
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      if (!count) return toast.error('You do not have permission to edit this line.')
      toast.success('Line updated successfully.')
    } else {
      const { error } = await supabase.from('salesdetail').insert([
        {
          transno,
          prodcode,
          quantity: n,
          price: 0, // papalitan ng server (price as of sales date)
          is_deleted: false,
          stamp: stamp('ADD'),
        },
      ])
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      toast.success('Line added successfully.')
    }
    setFormOpen(false)
    await load()
    onChanged()
  }

  async function handleDelete(l: Line) {
    const ok = await confirm({
      title: 'Delete line?',
      message: `Remove ${nameOf(l.prodcode)} from this sale? An admin can restore it later.`,
    })
    if (!ok) return
    const { error, count } = await supabase
      .from('salesdetail')
      .update({ is_deleted: true, stamp: stamp('DELETE') }, { count: 'exact' })
      .eq('transno', transno)
      .eq('prodcode', l.prodcode)
    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('You do not have permission to delete this line.')
    toast.success('Line deleted.')
    await load()
    onChanged()
  }

  async function handleRestore(l: Line) {
    const { error, count } = await supabase
      .from('salesdetail')
      .update({ is_deleted: false, stamp: stamp('RESTORE') }, { count: 'exact' })
      .eq('transno', transno)
      .eq('prodcode', l.prodcode)
    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('Only an admin can restore lines.')
    toast.success('Line restored.')
    await load()
    onChanged()
  }

  const field = (err?: string) =>
    `mt-1 w-full rounded-lg border bg-slate-950 p-2.5 text-sm text-white focus:outline-none ${
      err ? 'border-rose-500' : 'border-slate-800 focus:border-emerald-500'
    }`

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold">Sale Details — {transno}</h2>
            <p className="text-xs text-slate-500">Sales date: {salesdate}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {can('saledetail.add') && (
          <div className="mt-4 flex justify-end">
            <button
              onClick={openAdd}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500"
            >
              + Add Line
            </button>
          </div>
        )}

        {formOpen && (
          <form
            onSubmit={handleSave}
            noValidate
            className="mt-4 space-y-3 rounded-lg border border-slate-800 bg-slate-950/60 p-4"
          >
            <div className="grid gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="text-xs text-slate-400">Product</label>
                {editing ? (
                  <input disabled value={`${editing.prodcode} — ${nameOf(editing.prodcode)}`} className={`${field()} opacity-60`} />
                ) : (
                  <select value={prodcode} onChange={(e) => pickProduct(e.target.value)} className={field(errors.prodcode)}>
                    <option value="">-- Select product --</option>
                    {choices.map((p) => (
                      <option key={p.sku} value={p.sku}>{p.sku} — {p.name}</option>
                    ))}
                  </select>
                )}
                {errors.prodcode && <p className="mt-1 text-xs text-rose-400">{errors.prodcode}</p>}
              </div>
              <div>
                <label className="text-xs text-slate-400">Quantity</label>
                <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} className={field(errors.qty)} />
                {errors.qty && <p className="mt-1 text-xs text-rose-400">{errors.qty}</p>}
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Unit price (as of {salesdate}):{' '}
              <span className="font-semibold text-emerald-400">
                {unitPrice === null ? '—' : money(unitPrice)}
              </span>
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50">
                {saving ? 'Saving...' : editing ? 'Update Line' : 'Save Line'}
              </button>
            </div>
          </form>
        )}

        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-3">Product</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Unit Price</th>
                <th className="p-3">Line Total</th>
                {isAdmin && <th className="p-3">Status</th>}
                {isAdmin && <th className="p-3">Stamp</th>}
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr><td colSpan={7} className="p-4 text-center text-slate-500">Loading lines...</td></tr>
              ) : lines.length === 0 ? (
                <tr><td colSpan={7} className="p-4 text-center text-slate-500">No lines yet.</td></tr>
              ) : (
                lines.map((l) => (
                  <tr key={l.prodcode} className={l.is_deleted ? 'bg-amber-500/5' : ''}>
                    <td className="p-3 font-semibold text-white">{l.prodcode} — {nameOf(l.prodcode)}</td>
                    <td className="p-3">{l.quantity}</td>
                    <td className="p-3">{money(Number(l.price))}</td>
                    <td className="p-3 font-semibold text-emerald-400">
                      {money(Number(l.quantity) * Number(l.price))}
                    </td>
                    {isAdmin && (
                      <td className="p-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${l.is_deleted ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-400'}`}>
                          {l.is_deleted ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="max-w-[180px] truncate p-3 text-xs text-slate-500" title={l.stamp ?? ''}>
                        {l.stamp || '—'}
                      </td>
                    )}
                    <td className="whitespace-nowrap p-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {l.is_deleted ? (
                          isAdmin && (
                            <button onClick={() => handleRestore(l)} className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold hover:bg-emerald-500">
                              Restore
                            </button>
                          )
                        ) : (
                          <>
                            {can('saledetail.edit') && (
                              <button onClick={() => openEdit(l)} className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold hover:bg-amber-500">
                                Edit
                              </button>
                            )}
                            {can('saledetail.delete') && (
                              <button onClick={() => handleDelete(l)} className="rounded bg-red-600 px-3 py-1 text-xs font-semibold hover:bg-red-500">
                                Delete
                              </button>
                            )}
                            {!can('saledetail.edit') && !can('saledetail.delete') && (
                              <span className="text-slate-600">—</span>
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

        <p className="mt-4 text-right text-lg font-bold">
          Total: <span className="text-emerald-400">{money(total)}</span>
        </p>
      </div>
    </div>
  )
}