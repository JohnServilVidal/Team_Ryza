'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Search } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { useConfirm } from '@/app/components/NotifyProvider'
import JobForm, { JobValues } from './_components/JobForm'

// ASSUMPTIONS na hindi pa napapatunayan (i-check sa Supabase):
// - table: 'job' na may columns jobcode, jobdesc, is_deleted, stamp
// - rights: job.add, job.edit, job.delete
const TABLE = 'job'

type Job = {
  jobcode: string
  jobdesc: string | null
  is_deleted: boolean
  stamp: string | null
}

type Tab = 'active' | 'inactive' | 'all'

const friendly = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action..'
    : code === '23505'
    ? 'That Job Code already exists (it may belong to a deleted job).'
    : message

export default function JobsPage() {
  const supabase = useMemo(() => createClient(), [])
  const confirm = useConfirm()

  const [rows, setRows] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<string | null>(null)
  const [rights, setRights] = useState<string[]>([])
  const [email, setEmail] = useState('system')

  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<Tab>('active')

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Job | null>(null)
  const [saving, setSaving] = useState(false)

  const isAdmin = role === 'admin' || role === 'super_admin'
  const can = (code: string) => isAdmin || rights.includes(code)

  const stamp = (action: string) => `${action} ${email} ${new Date().toLocaleString()}`

  // Staff: active lang ang kukunin. Admin: lahat.
  const load = useCallback(
    async (admin: boolean) => {
      let q = supabase
        .from(TABLE)
        .select('jobcode, jobdesc, is_deleted, stamp')
        .order('jobcode')
      if (!admin) q = q.eq('is_deleted', false)

      const { data, error } = await q
      if (error) toast.error(friendly(error.message, error.code))
      setRows((data as Job[]) ?? [])
      setLoading(false)
    },
    [supabase]
  )

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setLoading(false)
        return
      }
      setEmail(user.email ?? 'system')

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()
      const { data: r } = await supabase
        .from('user_rights')
        .select('right_code')
        .eq('user_id', user.id)

      const admin = ['admin', 'super_admin'].includes(profile?.role ?? '')
      setRights((r ?? []).map((x) => x.right_code))
      setRole(profile?.role ?? 'staff')
      await load(admin)
    }
    init()
  }, [supabase, load])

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
    return [r.jobcode, r.jobdesc].some((v) => (v ?? '').toLowerCase().includes(q))
  })

  async function handleSave(values: JobValues) {
    setSaving(true)

    if (editing) {
      const { error, count } = await supabase
        .from(TABLE)
        .update(
          { jobdesc: values.jobdesc, stamp: stamp('EDIT') },
          { count: 'exact' }
        )
        .eq('jobcode', editing.jobcode)

      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      if (!count) return toast.error('You do not have permission to edit this job.')
      toast.success('Job updated successfully.')
    } else {
      const { error } = await supabase.from(TABLE).insert([
        {
          jobcode: values.jobcode,
          jobdesc: values.jobdesc,
          is_deleted: false,
          stamp: stamp('ADD'),
        },
      ])
      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      toast.success('Job added successfully.')
    }

    setOpen(false)
    setEditing(null)
    load(isAdmin)
  }

  async function handleDelete(j: Job) {
    const ok = await confirm({
      title: 'Delete job?',
      message: `Are you sure you want to delete "${j.jobdesc}"? An admin can restore it later.`,
    })
    if (!ok) return

    const { error, count } = await supabase
      .from(TABLE)
      .update({ is_deleted: true, stamp: stamp('DELETE') }, { count: 'exact' })
      .eq('jobcode', j.jobcode)

    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('You do not have permission to delete this job.')
    toast.success(`"${j.jobdesc}" was deleted.`)
    load(isAdmin)
  }

  async function handleRestore(j: Job) {
    const { error, count } = await supabase
      .from(TABLE)
      .update({ is_deleted: false, stamp: stamp('RESTORE') }, { count: 'exact' })
      .eq('jobcode', j.jobcode)

    if (error) return toast.error(friendly(error.message, error.code))
    if (!count) return toast.error('Only admin can restore jobs.')
    toast.success(`"${j.jobdesc}" was restored.`)
    load(isAdmin)
  }

  const colCount = isAdmin ? 5 : 3

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Job Management</h1>
            <p className="text-sm text-slate-400">Search, filter, and manage jobs.</p>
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
                placeholder="Search jobs..."
                className="w-56 rounded-lg border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {can('job.add') && (
              <button
                onClick={() => {
                  setEditing(null)
                  setOpen(true)
                }}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                + Add Job
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-4">Job Code</th>
                <th className="p-4">Description</th>
                {isAdmin && <th className="p-4">Status</th>}
                {isAdmin && <th className="p-4">Stamp</th>}
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    Loading jobs...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    No jobs found.
                  </td>
                </tr>
              ) : (
                visible.map((j) => (
                  <tr
                    key={j.jobcode}
                    className={j.is_deleted ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'}
                  >
                    <td className="p-4 font-semibold text-white">{j.jobcode}</td>
                    <td className="p-4">{j.jobdesc}</td>
                    {isAdmin && (
                      <td className="p-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            j.is_deleted
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {j.is_deleted ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-4 text-xs text-slate-500">{j.stamp || '—'}</td>
                    )}
                    <td className="p-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        {j.is_deleted ? (
                          isAdmin && (
                            <button
                              onClick={() => handleRestore(j)}
                              className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500"
                            >
                              Restore
                            </button>
                          )
                        ) : (
                          <>
                            {can('job.edit') && (
                              <button
                                onClick={() => {
                                  setEditing(j)
                                  setOpen(true)
                                }}
                                className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-amber-500"
                              >
                                Edit
                              </button>
                            )}
                            {can('job.delete') && (
                              <button
                                onClick={() => handleDelete(j)}
                                className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-red-500"
                              >
                                Delete
                              </button>
                            )}
                            {!can('job.edit') && !can('job.delete') && (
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

      <JobForm
        key={`${open}-${editing?.jobcode ?? 'new'}`}
        open={open}
        editing={!!editing}
        initial={
          editing
            ? { jobcode: editing.jobcode, jobdesc: editing.jobdesc ?? '' }
            : { jobcode: '', jobdesc: '' }
        }
        existingCodes={rows.map((r) => r.jobcode)}
        saving={saving}
        onSubmit={handleSave}
        onCancel={() => {
          setOpen(false)
          setEditing(null)
        }}
      />
    </div>
  )
}
