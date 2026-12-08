'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Search } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { useConfirm } from '@/app/components/NotifyProvider'

const TABLE = 'department'
const LIMITS = { deptcode: 3, deptname: 20 }

type Dept = {
  deptcode: string
  deptname: string | null
  is_deleted: boolean
  stamp: string | null
}
type Tab = 'active' | 'inactive' | 'all'
type Errors = { deptcode?: string; deptname?: string }

const friendly = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action.'
    : code === '23505'
    ? 'That department code already exists.'
    : message

export default function DepartmentsPage() {
  const supabase = useMemo(() => createClient(), [])
  const confirm = useConfirm()

  const [rows, setRows] = useState<Dept[]>([])
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<string | null>(null)
  const [rights, setRights] = useState<string[]>([])
  const [email, setEmail] = useState('system')

  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<Tab>('active')

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Dept | null>(null)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)

  const isAdmin = role === 'admin' || role === 'super_admin'
  const can = (c: string) => isAdmin || rights.includes(c)

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select('deptcode, deptname, is_deleted, stamp')
      .order('deptcode')
    if (error) toast.error(friendly(error.message, error.code))
    setRows((data as Dept[]) ?? [])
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

  const stamp = (a: string) => `${a} ${email} ${new Date().toLocaleString()}`.slice(0, 60)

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
    return [r.deptcode, r.deptname].some((v) => (v ?? '').toLowerCase().includes(q))
  })

  function nextCode() {
    const nums = rows.map((r) => parseInt(r.deptcode.replace(/\D/g, ''), 10)).filter((n) => !isNaN(n))
    const n = (nums.length ? Math.max(...nums) : 0) + 1
    return 'D' + String(n).padStart(2, '0')
  }

  function openAdd() {
    setEditing(null)
    setCode(nextCode())
    setName('')
    setErrors({})
    setOpen(true)
  }

  function openEdit(d: Dept) {
    setEditing(d)
    setCode(d.deptcode)
    setName(d.deptname ?? '')
    setErrors({})
    setOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    const n = name.trim()
    const found: Errors = {}
    if (!editing) {
      if (!/^D\d{2}$/.test(c)) found.deptcode = 'Use the format D01.'
      else if (rows.some((r) => r.deptcode.toUpperCase() === c))
        found.deptcode = 'That department code already exists.'
    }
    if (!n) found.deptname = 'Department name is required.'
    else if (n.length > LIMITS.deptname) found.deptname = `Maximum ${LIMITS.deptname} characters.`
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    if (editing) {
      const { error, count } = await supabase
        .from(TABLE)
        .update({ deptname: n, stamp: stamp('EDIT') }, { count: 'exact' })
        .eq('deptcode', editing.deptcode)
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      if (!count) return toast.error('You do not have permission to edit this department.')
      toast.success('Department updated successfully.')
    } else {
      const { error } = await supabase.from(TABLE).insert([
        { deptcode: c, deptname: n, is_deleted: false, stamp: stamp('ADD') },
      ])
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      toast.success('Department added successfully.')
    }
    setOpen(false)
    load()
  }

  async function handleDelete(d: Dept) {
    const ok = await confirm({
      title: 'Delete department?',
      message: `Are you sure you want to delete "${d.deptname}"? An admin can restore it later.`,
    })
    if (!ok) return
    const { error, count } = await supabase
      .from(TABLE)
      .update({ is_deleted: true, stamp: stamp('DELETE') }, { count: 'exact' })
      .eq('deptcode', d.deptcode)
    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('You do not have permission to delete this department.')
    toast.success(`"${d.deptname}" was deleted.`)
    load()
  }

  async function handleRestore(d: Dept) {
    const { error, count } = await supabase
      .from(TABLE)
      .update({ is_deleted: false, stamp: stamp('RESTORE') }, { count: 'exact' })
      .eq('deptcode', d.deptcode)
    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('Only an admin can restore departments.')
    toast.success(`"${d.deptname}" was restored.`)
    load()
  }

  const field = (err?: string) =>
    `mt-1 w-full rounded-lg border bg-slate-950 p-2.5 text-sm text-white focus:outline-none ${
      err ? 'border-rose-500' : 'border-slate-800 focus:border-emerald-500'
    }`

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Department Management</h1>
            <p className="text-sm text-slate-400">Search and manage departments.</p>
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
                placeholder="Search departments..."
                className="w-56 rounded-lg border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {can('department.add') && (
              <button
                onClick={openAdd}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                + Add Department
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-4">Dept Code</th>
                <th className="p-4">Department Name</th>
                {isAdmin && <th className="p-4">Status</th>}
                {isAdmin && <th className="p-4">Stamp</th>}
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr><td colSpan={5} className="p-4 text-center text-slate-500">Loading departments...</td></tr>
              ) : visible.length === 0 ? (
                <tr><td colSpan={5} className="p-4 text-center text-slate-500">No departments found.</td></tr>
              ) : (
                visible.map((d) => (
                  <tr key={d.deptcode} className={d.is_deleted ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'}>
                    <td className="p-4 font-semibold text-white">{d.deptcode}</td>
                    <td className="p-4">{d.deptname}</td>
                    {isAdmin && (
                      <td className="p-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          d.is_deleted ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-400'
                        }`}>
                          {d.is_deleted ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="max-w-[220px] truncate p-4 text-xs text-slate-500" title={d.stamp ?? ''}>
                        {d.stamp || '—'}
                      </td>
                    )}
                    <td className="whitespace-nowrap p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {d.is_deleted ? (
                          isAdmin && (
                            <button onClick={() => handleRestore(d)} className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500">
                              Restore
                            </button>
                          )
                        ) : (
                          <>
                            {can('department.edit') && (
                              <button onClick={() => openEdit(d)} className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-500">
                                Edit
                              </button>
                            )}
                            {can('department.delete') && (
                              <button onClick={() => handleDelete(d)} className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500">
                                Delete
                              </button>
                            )}
                            {!can('department.edit') && !can('department.delete') && (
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

      {open && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            noValidate
            className="w-full max-w-md space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
          >
            <h2 className="text-xl font-bold">{editing ? 'Edit Department' : 'Add New Department'}</h2>

            <div>
              <label className="text-xs text-slate-400">Department Code</label>
              <input
                disabled={!!editing}
                maxLength={LIMITS.deptcode}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className={`${field(errors.deptcode)} disabled:opacity-50`}
              />
              {errors.deptcode && <p className="mt-1 text-xs text-rose-400">{errors.deptcode}</p>}
            </div>

            <div>
              <label className="text-xs text-slate-400">Department Name</label>
              <input
                maxLength={LIMITS.deptname}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={field(errors.deptname)}
              />
              {errors.deptname && <p className="mt-1 text-xs text-rose-400">{errors.deptname}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50">
                {saving ? 'Saving...' : editing ? 'Update Department' : 'Save Department'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}