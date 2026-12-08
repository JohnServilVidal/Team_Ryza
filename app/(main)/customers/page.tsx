'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Search } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { useConfirm } from '@/app/components/NotifyProvider'

const TABLE = 'customer' // palitan kung iba ang pangalan ng base table

type Customer = {
  custno: string
  custname: string | null
  address: string | null
  payterm: string | null
  is_deleted: boolean
  stamp: string | null
}

type Tab = 'active' | 'inactive' | 'all'
const TERMS = ['15D', '30D', '45D', '60D', 'COD']

const friendly = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action..'
    : code === '23505'
    ? 'That Customer No. already exists..'
    : message

export default function CustomersPage() {
  const supabase = useMemo(() => createClient(), [])
  const confirm = useConfirm()

  const [rows, setRows] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<string | null>(null)
  const [rights, setRights] = useState<string[]>([])
  const [email, setEmail] = useState('system')

  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<Tab>('active')

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [form, setForm] = useState({ custno: '', custname: '', address: '', payterm: '' })
  const [saving, setSaving] = useState(false)

  const isAdmin = role === 'admin' || role === 'super_admin'
  const can = (code: string) => isAdmin || rights.includes(code)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select('custno, custname, address, payterm, is_deleted, stamp')
      .order('custno')
    if (error) toast.error(friendly(error.message, error.code))
    setRows((data as Customer[]) ?? [])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setEmail(user.email ?? 'system')

      const { data: profile } = await supabase
        .from('profiles').select('role').eq('id', user.id).single()
      const { data: r } = await supabase
        .from('user_rights').select('right_code').eq('user_id', user.id)

      setRights((r ?? []).map((x) => x.right_code))
      setRole(profile?.role ?? 'staff')
      await load()
    }
    init()
  }, [supabase, load])

  const stamp = (action: string) => `${action} ${email} ${new Date().toLocaleString()}`

  // Staff: active lang. Admin: ayon sa tab.
  const counts = {
    active: rows.filter((r) => !r.is_deleted).length,
    inactive: rows.filter((r) => r.is_deleted).length,
    all: rows.length,
  }

  const visible = rows.filter((r) => {
    if (!isAdmin && r.is_deleted) return false
    if (isAdmin) {
      if (tab === 'active' && r.is_deleted) return false
      if (tab === 'inactive' && !r.is_deleted) return false
    }
    const q = search.trim().toLowerCase()
    if (!q) return true
    return [r.custno, r.custname, r.address, r.payterm]
      .some((v) => (v ?? '').toLowerCase().includes(q))
  })

  function nextCustNo() {
    const nums = rows.map((r) => parseInt(r.custno.replace(/\D/g, ''), 10)).filter((n) => !isNaN(n))
    const n = (nums.length ? Math.max(...nums) : 0) + 1
    return 'C' + String(n).padStart(4, '0')
  }

  function openAdd() {
    setEditing(null)
    setForm({ custno: nextCustNo(), custname: '', address: '', payterm: '30D' })
    setOpen(true)
  }

  function openEdit(c: Customer) {
    setEditing(c)
    setForm({
      custno: c.custno,
      custname: c.custname ?? '',
      address: c.address ?? '',
      payterm: c.payterm ?? '',
    })
    setOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)

    if (editing) {
      const { error, count } = await supabase
        .from(TABLE)
        .update(
          {
            custname: form.custname,
            address: form.address,
            payterm: form.payterm,
            stamp: stamp('EDIT'),
          },
          { count: 'exact' }
        )
        .eq('custno', editing.custno)

      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      if (!count) return toast.error('You do not have permission to edit this customer..')
      toast.success('Customer updated successfully.')
    } else {
      const { error } = await supabase.from(TABLE).insert([
        {
          custno: form.custno.trim(),
          custname: form.custname,
          address: form.address,
          payterm: form.payterm,
          is_deleted: false,
          stamp: stamp('ADD'),
        },
      ])
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      toast.success('Customer added successfully.')
    }

    setOpen(false)
    load()
  }

  async function handleDelete(c: Customer) {
    const ok = await confirm({
      title: 'Delete customer?',
      message: `Are you sure you want to delete "${c.custname}"? An admin can restore it later.`,
    })
    if (!ok) return

    const { error, count } = await supabase
      .from(TABLE)
      .update({ is_deleted: true, stamp: stamp('DELETE') }, { count: 'exact' })
      .eq('custno', c.custno)

    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('You do not have permission to delete this customer..')
    toast.success(`"${c.custname}" was deleted.`)
    load()
  }

  async function handleRestore(c: Customer) {
    const { error, count } = await supabase
      .from(TABLE)
      .update({ is_deleted: false, stamp: stamp('RESTORE') }, { count: 'exact' })
      .eq('custno', c.custno)

    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('Only admin can restore customers.')
    toast.success(`"${c.custname}" was restored.`)
    load()
  }

  const inputClass =
    'w-full rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none'

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Customer Management</h1>
            <p className="text-sm text-slate-400">Search, filter, and manage customers.</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isAdmin && (
              <div className="flex rounded-lg border border-white/10 bg-slate-900 p-1 text-xs">
                {(['active', 'inactive', 'all'] as Tab[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`rounded-md px-3 py-1.5 font-semibold capitalize transition ${
                      tab === t ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t} ({counts[t]})
                  </button>
                ))}
              </div>
            )}

            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customers..."
                className="w-56 rounded-lg border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {can('customer.add') && (
              <button
                onClick={openAdd}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                + Add Customer
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-4">Cust No</th>
                <th className="p-4">Customer Name</th>
                <th className="p-4">Address</th>
                <th className="p-4">Pay Terms</th>
                {isAdmin && <th className="p-4">Status</th>}
                {isAdmin && <th className="p-4">Stamp</th>}
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-500">Loading customers...</td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-500">No customers found.</td>
                </tr>
              ) : (
                visible.map((c) => (
                  <tr key={c.custno} className={c.is_deleted ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'}>
                    <td className="p-4 font-semibold text-white">{c.custno}</td>
                    <td className="p-4">{c.custname}</td>
                    <td className="p-4 text-slate-400">{c.address || '—'}</td>
                    <td className="p-4">{c.payterm || '—'}</td>
                    {isAdmin && (
                      <td className="p-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            c.is_deleted
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {c.is_deleted ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    )}
                    {isAdmin && <td className="p-4 text-xs text-slate-500">{c.stamp || '—'}</td>}
                    <td className="p-4 text-right whitespace-nowrap">
  <div className="flex items-center justify-end gap-2"></div>
                      {c.is_deleted ? (
                        isAdmin && (
                          <button
                            onClick={() => handleRestore(c)}
                            className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500"
                          >
                            Restore
                          </button>
                        )
                      ) : (
                        <>
                          {can('customer.edit') && (
                            <button
                              onClick={() => openEdit(c)}
                              className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-amber-500"
                            >
                              Edit
                            </button>
                          )}
                          {can('customer.delete') && (
                            <button
                              onClick={() => handleDelete(c)}
                              className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-red-500"
                            >
                              Delete
                            </button>
                          )}
                          {!can('customer.edit') && !can('customer.delete') && (
                            <span className="text-slate-600">—</span>
                          )}
                        </>
                      )}
                      
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
          >
            <h2 className="text-xl font-bold">{editing ? 'Edit Customer' : 'Add New Customer'}</h2>
            <div>
              <label className="text-xs text-slate-400">Customer No.</label>
              <input
                required
                disabled={!!editing}
                value={form.custno}
                onChange={(e) => setForm({ ...form, custno: e.target.value })}
                className={`${inputClass} mt-1 disabled:opacity-50`}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Customer Name</label>
              <input
                required
                value={form.custname}
                onChange={(e) => setForm({ ...form, custname: e.target.value })}
                className={`${inputClass} mt-1`}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Address</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={`${inputClass} mt-1`}
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Pay Terms</label>
              <input
                list="terms"
                maxLength={3}
                value={form.payterm}
                onChange={(e) => setForm({ ...form, payterm: e.target.value })}
                className={`${inputClass} mt-1`}
              />
              <datalist id="terms">
                {TERMS.map((t) => <option key={t} value={t} />)}
              </datalist>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}