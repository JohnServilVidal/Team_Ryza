'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Search } from 'lucide-react'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import EmployeeForm, { EmployeeValues } from './_components/EmployeeForm'

// Issue #138: listahan, search, filter.
// Issue #139: Add at Edit (form). Delete/restore ay para sa ibang issue.
//
// Admin: kumukuha sa 'employee' table (kasama ang deleted).
// Staff: kumukuha sa 'employee_active' view (active lang, server-side).

type Employee = {
  empno: string
  lastname: string | null
  firstname: string | null
  gender: string | null
  birthdate: string | null
  hiredate: string | null
  sepdate: string | null
  is_deleted: boolean
  stamp: string | null
}

type Tab = 'active' | 'inactive' | 'all'
type Employment = 'all' | 'employed' | 'separated'

const dash = (v: string | null | undefined) => (v && v.trim() ? v.trim() : '—')

const friendly = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action..'
    : code === '23505'
    ? 'That employee number was just taken. Please try again.'
    : code === '23514'
    ? 'Gender must be M or F.'
    : code === '22001'
    ? 'One of the values is too long.'
    : message

export default function EmployeesPage() {
  const supabase = useMemo(() => createClient(), [])

  const [rows, setRows] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<string | null>(null)
  const [rights, setRights] = useState<string[]>([])
  const [email, setEmail] = useState('system')

  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<Tab>('active')
  const [employment, setEmployment] = useState<Employment>('all')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Employee | null>(null)
  const [saving, setSaving] = useState(false)

  const isAdmin = role === 'admin' || role === 'super_admin'
  const can = (code: string) => isAdmin || rights.includes(code)

  // 60 characters lang ang stamp column ng employee table
  const stamp = (action: string) =>
    `${action} ${email} ${new Date().toLocaleString()}`.slice(0, 60)

  const load = useCallback(
    async (admin: boolean) => {
      if (admin) {
        const { data, error } = await supabase
          .from('employee')
          .select(
            'empno, lastname, firstname, gender, birthdate, hiredate, sepdate, is_deleted, stamp'
          )
          .order('empno')
        if (error) toast.error(error.message)
        setRows((data as Employee[]) ?? [])
      } else {
        const { data, error } = await supabase
          .from('employee_active')
          .select('empno, lastname, firstname, gender, birthdate, hiredate, sepdate')
          .order('empno')
        if (error) toast.error(error.message)
        setRows(
          ((data ?? []) as Omit<Employee, 'is_deleted' | 'stamp'>[]).map((e) => ({
            ...e,
            is_deleted: false,
            stamp: null,
          }))
        )
      }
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

  // Kunin ang pinakabagong empno sa database (hindi sa lokal na listahan),
  // para hindi magbanggaan kahit may deleted rows o ibang user na nag-add.
  async function nextEmpNo() {
    const { data } = await supabase
      .from('employee')
      .select('empno')
      .order('empno', { ascending: false })
      .limit(1)
    const last = data?.[0]?.empno ?? '00000'
    const n = parseInt(String(last).replace(/\D/g, ''), 10) || 0
    return String(n + 1).padStart(5, '0')
  }

  async function handleSave(values: EmployeeValues) {
    setSaving(true)

    const common = {
      lastname: values.lastname,
      firstname: values.firstname,
      gender: values.gender,
      birthdate: values.birthdate,
      hiredate: values.hiredate,
      sepdate: values.sepdate || null,
    }

    if (editing) {
      const { error, count } = await supabase
        .from('employee')
        .update({ ...common, stamp: stamp('EDIT') }, { count: 'exact' })
        .eq('empno', editing.empno)

      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      if (!count) return toast.error('You do not have permission to edit this employee.')
      toast.success('Employee updated successfully.')
    } else {
      const empno = await nextEmpNo()
      const { error } = await supabase.from('employee').insert([
        { empno, ...common, is_deleted: false, stamp: stamp('ADD') },
      ])

      setSaving(false)
      if (error) return toast.error(friendly(error.message, error.code))
      toast.success(`Employee ${empno} added successfully.`)
    }

    setFormOpen(false)
    setEditing(null)
    load(isAdmin)
  }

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

    if (employment === 'employed' && r.sepdate) return false
    if (employment === 'separated' && !r.sepdate) return false

    const q = search.trim().toLowerCase()
    if (!q) return true
    return [r.empno, r.lastname, r.firstname, r.gender, r.birthdate, r.hiredate, r.sepdate]
      .some((v) => (v ?? '').toLowerCase().includes(q))
  })

  const colCount = isAdmin ? 10 : 8

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Employees</h1>
            <p className="text-sm text-slate-400">Search, filter, and manage employees.</p>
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

            <select
              value={employment}
              onChange={(e) => setEmployment(e.target.value as Employment)}
              className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">All employees</option>
              <option value="employed">Currently employed</option>
              <option value="separated">Separated</option>
            </select>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employees..."
                className="w-56 rounded-lg border border-white/10 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {can('employee.add') && (
              <button
                onClick={() => {
                  setEditing(null)
                  setFormOpen(true)
                }}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                + Add Employee
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-4">Emp No</th>
                <th className="p-4">Last Name</th>
                <th className="p-4">First Name</th>
                <th className="p-4">Gender</th>
                <th className="p-4">Birth Date</th>
                <th className="p-4">Hire Date</th>
                <th className="p-4">Sep Date</th>
                {isAdmin && <th className="p-4">Status</th>}
                {isAdmin && <th className="p-4">Stamp</th>}
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    Loading employees...
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    {rows.length === 0
                      ? 'No employees found.'
                      : 'No employees match your search.'}
                  </td>
                </tr>
              ) : (
                visible.map((e) => (
                  <tr
                    key={e.empno}
                    className={e.is_deleted ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'}
                  >
                    <td className="p-4 font-semibold text-white">{e.empno}</td>
                    <td className="p-4">{dash(e.lastname)}</td>
                    <td className="p-4">{dash(e.firstname)}</td>
                    <td className="p-4">{dash(e.gender)}</td>
                    <td className="p-4 whitespace-nowrap">{dash(e.birthdate)}</td>
                    <td className="p-4 whitespace-nowrap">{dash(e.hiredate)}</td>
                    <td className="p-4 whitespace-nowrap">{dash(e.sepdate)}</td>
                    {isAdmin && (
                      <td className="p-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            e.is_deleted
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {e.is_deleted ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-4 text-xs text-slate-500">{dash(e.stamp)}</td>
                    )}
                    <td className="p-4 text-right whitespace-nowrap">
  <div className="flex items-center justify-end gap-2">
    {!e.is_deleted && (
      <Link
        href={`/employees/profile?empno=${e.empno}`}
        className="rounded bg-slate-700 px-3 py-1 text-xs font-semibold text-white transition hover:bg-slate-600"
      >
        Profile
      </Link>
    )}
    {!e.is_deleted && can('employee.edit') && (
      <button
        onClick={() => {
          setEditing(e)
          setFormOpen(true)
        }}
        className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white transition hover:bg-amber-500"
      >
        Edit
      </button>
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

      <EmployeeForm
        key={`${formOpen}-${editing?.empno ?? 'new'}`}
        open={formOpen}
        editing={!!editing}
        empno={editing?.empno ?? ''}
        initial={
          editing
            ? {
                lastname: editing.lastname ?? '',
                firstname: editing.firstname ?? '',
                gender: (editing.gender ?? '').trim(),
                birthdate: editing.birthdate ?? '',
                hiredate: editing.hiredate ?? '',
                sepdate: editing.sepdate ?? '',
              }
            : { lastname: '', firstname: '', gender: '', birthdate: '', hiredate: '', sepdate: '' }
        }
        saving={saving}
        onSubmit={handleSave}
        onCancel={() => {
          setFormOpen(false)
          setEditing(null)
        }}
      />
    </div>
  )
}
