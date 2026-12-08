'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Search } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { useConfirm } from '@/app/components/NotifyProvider'
import SaleDetailsDialog from './_components/SaleDetailsDialog'
import SaleHeaderForm, {
  SaleValues,
  CustomerOption,
  EmployeeOption,
} from './_components/SaleHeaderForm'

type Sale = {
  transno: string
  salesdate: string | null
  custno: string | null
  empno: string | null
  is_deleted: boolean
  stamp: string | null
  salesdetail: { quantity: number; price: number; is_deleted: boolean }[] | null
}

type Tab = 'active' | 'inactive' | 'all'

const money = (n: number) =>
  '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const friendly = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action.'
    : code === '23505'
    ? 'That transaction number was just taken. Please try again.'
    : message

export default function SalesPage() {
  const supabase = useMemo(() => createClient(), [])
  const confirm = useConfirm()

  const [sales, setSales] = useState<Sale[]>([])
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [employees, setEmployees] = useState<EmployeeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<string | null>(null)
  const [rights, setRights] = useState<string[]>([])
  const [email, setEmail] = useState('system')

  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<Tab>('active')

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Sale | null>(null)
  const [saving, setSaving] = useState(false)
  const [detailSale, setDetailSale] = useState<Sale | null>(null)
    const [initial, setInitial] = useState<SaleValues>({
    transno: '',
    salesdate: '',
    custno: '',
    empno: '',
  })

  const isAdmin = role === 'admin' || role === 'super_admin'
  const can = (code: string) => isAdmin || rights.includes(code)

  const load = useCallback(async () => {
    const [s, c, e] = await Promise.all([
      supabase
        .from('sales')
        .select('transno, salesdate, custno, empno, is_deleted, stamp, salesdetail(quantity, price, is_deleted)')
        .order('transno', { ascending: false }),
      supabase.from('customer').select('custno, custname'),
      supabase.from('employee_active').select('empno, firstname, lastname').order('empno'),
    ])
    const err = s.error || c.error || e.error
    if (err) toast.error(friendly(err.message, err.code))
    setSales((s.data as unknown as Sale[]) ?? [])
    setCustomers((c.data as CustomerOption[]) ?? [])
    setEmployees((e.data as EmployeeOption[]) ?? [])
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

  // stamp column is varchar(60)
  const stamp = (action: string) =>
    `${action} ${email} ${new Date().toLocaleString()}`.slice(0, 60)

  const custName = (no: string | null) =>
    customers.find((c) => c.custno === no)?.custname ?? no ?? '—'
  const empName = (no: string | null) => {
    const m = employees.find((x) => x.empno === no)
    return m ? `${m.firstname ?? ''} ${m.lastname ?? ''}`.trim() : no ?? '—'
  }
  const totalOf = (s: Sale) =>
    (s.salesdetail ?? [])
      .filter((d) => !d.is_deleted)
      .reduce((sum, d) => sum + Number(d.quantity) * Number(d.price), 0)

  const counts = {
    active: sales.filter((s) => !s.is_deleted).length,
    inactive: sales.filter((s) => s.is_deleted).length,
    all: sales.length,
  }

  const visible = sales.filter((s) => {
    if (!isAdmin && s.is_deleted) return false
    if (isAdmin) {
      if (tab === 'active' && s.is_deleted) return false
      if (tab === 'inactive' && !s.is_deleted) return false
    }
    const q = search.trim().toLowerCase()
    if (!q) return true
    return [s.transno, s.salesdate, s.custno, custName(s.custno), s.empno, empName(s.empno)]
      .some((v) => (v ?? '').toLowerCase().includes(q))
  })

    async function openAdd() {
    const { data, error } = await supabase.rpc('next_transno')
    if (error || !data) {
      return toast.error(
        friendly(error?.message ?? 'Could not get a transaction number.', error?.code)
      )
    }
    setInitial({
      transno: data as string,
      salesdate: new Date().toLocaleDateString('en-CA'),
      custno: '',
      empno: '',
    })
    setEditing(null)
    setOpen(true)
  }

  function openEdit(s: Sale) {
    setInitial({
      transno: s.transno,
      salesdate: s.salesdate ?? new Date().toLocaleDateString('en-CA'),
      custno: s.custno ?? '',
      empno: s.empno ?? '',
    })
    setEditing(s)
    setOpen(true)
  }

  async function handleSave(values: SaleValues) {
    setSaving(true)
    if (editing) {
      const { error, count } = await supabase
        .from('sales')
        .update(
          { salesdate: values.salesdate, custno: values.custno, empno: values.empno, stamp: stamp('EDIT') },
          { count: 'exact' }
        )
        .eq('transno', editing.transno)
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      if (!count) return toast.error('You do not have permission to edit this sale.')
      toast.success('Sale updated successfully.')
    } else {
      const { error } = await supabase.from('sales').insert([
        {
          transno: values.transno,
          salesdate: values.salesdate,
          custno: values.custno,
          empno: values.empno,
          is_deleted: false,
          stamp: stamp('ADD'),
        },
      ])
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      toast.success('Sale added successfully.')
    }
    setOpen(false)
    load()
  }

  async function handleDelete(s: Sale) {
    const ok = await confirm({
      title: 'Delete sale?',
      message: `Are you sure you want to delete ${s.transno}? An admin can restore it later.`,
    })
    if (!ok) return
    const { error, count } = await supabase
      .from('sales')
      .update({ is_deleted: true, stamp: stamp('DELETE') }, { count: 'exact' })
      .eq('transno', s.transno)
    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('You do not have permission to delete this sale.')
    toast.success(`${s.transno} was deleted.`)
    load()
  }

  async function handleRestore(s: Sale) {
    const { error, count } = await supabase
      .from('sales')
      .update({ is_deleted: false, stamp: stamp('RESTORE') }, { count: 'exact' })
      .eq('transno', s.transno)
    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('Only an admin can restore sales.')
    toast.success(`${s.transno} was restored.`)
    load()
  }


  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Sales Management</h1>
            <p className="text-sm text-slate-400">Search sales and create new transactions.</p>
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
                placeholder="Search sales..."
                className="w-56 rounded-lg border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {can('sale.add') && (
              <button
                onClick={openAdd}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                + New Sale
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-4">Trans No</th>
                <th className="p-4">Sales Date</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Employee</th>
                <th className="p-4">Total</th>
                {isAdmin && <th className="p-4">Status</th>}
                {isAdmin && <th className="p-4">Stamp</th>}
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr><td colSpan={8} className="p-4 text-center text-slate-500">Loading sales...</td></tr>
              ) : visible.length === 0 ? (
                <tr><td colSpan={8} className="p-4 text-center text-slate-500">No sales found.</td></tr>
              ) : (
                visible.map((s) => (
                  <tr key={s.transno} className={s.is_deleted ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'}>
                    <td className="p-4 font-semibold text-white">{s.transno}</td>
                    <td className="p-4">{s.salesdate ?? '—'}</td>
                    <td className="p-4">{s.custno} — {custName(s.custno)}</td>
                    <td className="p-4">{s.empno} — {empName(s.empno)}</td>
                    <td className="p-4 font-semibold text-emerald-400">
                      {s.is_deleted ? money(0) : money(totalOf(s))}
                    </td>
                    {isAdmin && (
                      <td className="p-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            s.is_deleted ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {s.is_deleted ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="max-w-[220px] truncate p-4 text-xs text-slate-500" title={s.stamp ?? ''}>
                        {s.stamp || '—'}
                      </td>
                    )}
                    <td className="whitespace-nowrap p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {can('saledetail.view') && !s.is_deleted && (
  <button
    onClick={() => setDetailSale(s)}
    className="rounded bg-slate-700 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-600"
  >
    Details
  </button>
)}
                        {s.is_deleted ? (
                          isAdmin && (
                            <button
                              onClick={() => handleRestore(s)}
                              className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                            >
                              Restore
                            </button>
                          )
                        ) : (
                          <>
                            {can('sale.edit') && (
                              <button
                                onClick={() => openEdit(s)}
                                className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-500"
                              >
                                Edit
                              </button>
                            )}
                            {can('sale.delete') && (
                              <button
                                onClick={() => handleDelete(s)}
                                className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500"
                              >
                                Delete
                              </button>
                            )}
                            {!can('sale.edit') && !can('sale.delete') && (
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
      </div>

      <SaleHeaderForm
        key={`${open}-${initial.transno}`}
        open={open}
        editing={!!editing}
        initial={initial}
        customers={customers.filter((c) => c.custno)}
        employees={employees}
        saving={saving}
        onSubmit={handleSave}
        onCancel={() => setOpen(false)}
      />
      {detailSale && (
  <SaleDetailsDialog
    key={detailSale.transno}
    transno={detailSale.transno}
    salesdate={detailSale.salesdate ?? ''}
    isAdmin={isAdmin}
    can={can}
    email={email}
    onClose={() => setDetailSale(null)}
    onChanged={load}
  />
)}
    </div>
  )
}