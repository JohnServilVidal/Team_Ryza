'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Printer } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'

type Tab = 'products' | 'active' | 'all' | 'history'

type ProductRow = Product & { price: number | null }
type Product = { prodcode: string; description: string | null; unit: string | null }
type Price = { prodcode: string; effdate: string; unitprice: number }
type Employee = {
  empno: string
  lastname: string | null
  firstname: string | null
  gender: string | null
  birthdate: string | null
  hiredate: string | null
  sepdate: string | null
}
type History = {
  empno: string
  jobcode: string
  effdate: string
  salary: number | null
  deptcode: string | null
}
type Job = { jobcode: string; jobdesc: string | null }
type Dept = { deptcode: string; deptname: string | null }

const TABS: { key: Tab; label: string }[] = [
  { key: 'products', label: 'Product Master List' },
  { key: 'active', label: 'Active Employees' },
  { key: 'all', label: 'All Employees' },
  { key: 'history', label: 'Employee Job History' },
]

const TITLES: Record<Tab, string> = {
  products: 'Product Master List (Current Price)',
  active: 'Active Employees (Not Separated)',
  all: 'All Employees (Including Separated)',
  history: 'Employee Job History',
}

const money = (n: number | null) =>
  n === null || Number.isNaN(n)
    ? '—'
    : '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const dash = (v: string | null | undefined) => v || '—'

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-400">
      {children}
    </th>
  )
}

function Empty({ cols, text }: { cols: number; text: string }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-6 text-center text-slate-500">
        {text}
      </td>
    </tr>
  )
}

export default function ReportsListsPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])

  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [tab, setTab] = useState<Tab>('products')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [productRows, setProductRows] = useState<ProductRow[]>([])
  const [generatedAt, setGeneratedAt] = useState('')
  const [employees, setEmployees] = useState<Employee[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [depts, setDepts] = useState<Dept[]>([])

  const [empNo, setEmpNo] = useState('')
  const [history, setHistory] = useState<History[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)

  // Only admin and super_admin may open these reports
  useEffect(() => {
    async function checkRole() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        router.replace('/login')
        return
      }
      const { data } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()
      const role = data?.role ?? 'staff'
      if (role === 'admin' || role === 'super_admin') {
        setAllowed(true)
      } else {
        router.replace('/dashboard')
      }
    }
    checkRole()
  }, [supabase, router])

  // Load report data once access is confirmed
  useEffect(() => {
    if (!allowed) return
    async function load() {
      const [p, pr, e, j, d] = await Promise.all([
        supabase.from('product_active').select('prodcode, description, unit').order('prodcode'),
        supabase.from('pricehist_active').select('prodcode, effdate, unitprice'),
        supabase
          .from('employee_active')
          .select('empno, lastname, firstname, gender, birthdate, hiredate, sepdate')
          .order('empno'),
        supabase.from('job').select('jobcode, jobdesc'),
        supabase.from('department').select('deptcode, deptname'),
      ])
      const firstError = p.error || pr.error || e.error || j.error || d.error
      if (firstError) setError(firstError.message)
      const today = new Date().toLocaleDateString('en-CA')
const priceList = (pr.data as Price[]) ?? []
const rows = ((p.data as Product[]) ?? []).map((prod) => {
  const current = priceList
    .filter((x) => x.prodcode === prod.prodcode && x.effdate <= today)
    .sort((a, b) => b.effdate.localeCompare(a.effdate))[0]
  return { ...prod, price: current ? Number(current.unitprice) : null }
})
setProductRows(rows)
setGeneratedAt(new Date().toLocaleString())
      setEmployees((e.data as Employee[]) ?? [])
      setJobs((j.data as Job[]) ?? [])
      setDepts((d.data as Dept[]) ?? [])
      setLoading(false)
    }
    load()
  }, [allowed, supabase])

  // Load job history of the chosen employee
useEffect(() => {
  if (!empNo) return
  async function loadHistory() {
    setHistoryLoading(true)
    const { data, error: err } = await supabase
      .from('jobhistory_active')
      .select('empno, jobcode, effdate, salary, deptcode')
      .eq('empno', empNo)
      .order('effdate', { ascending: false })
    if (err) setError(err.message)
    setHistory((data as History[]) ?? [])
    setHistoryLoading(false)
  }
  loadHistory()
}, [empNo, supabase])

  
  const activeEmployees = employees.filter((e) => !e.sepdate)
  const employeeList = tab === 'active' ? activeEmployees : employees
  const selected = employees.find((e) => e.empno === empNo)
  const shownHistory = empNo ? history : []

  const jobName = (code: string) => {
    const j = jobs.find((x) => x.jobcode === code)
    return j?.jobdesc ? `${code} — ${j.jobdesc}` : code
  }
  const deptName = (code: string | null) => {
    if (!code) return '—'
    const d = depts.find((x) => x.deptcode === code)
    return d?.deptname ? `${code} — ${d.deptname}` : code
  }

  if (allowed === null) {
    return <p className="p-10 text-slate-400">Checking access...</p>
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-10">
      <style>{`
        @media print {
          aside, .no-print { display: none !important; }
          html, body { background: #fff !important; }
          .print-area, .print-area * {
            color: #000 !important;
            background: #fff !important;
            border-color: #ccc !important;
          }
        }
      `}</style>

      <div className="no-print flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Master Lists &amp; Employee Reports</h1>
          <p className="text-sm text-slate-400">Admin and Super Admin only.</p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
        >
          <Printer size={16} />
          Print / Save as PDF
        </button>
      </div>

      <div className="no-print flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === t.key
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-white/5 text-slate-400 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="no-print rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          Could not load some data: {error}
        </div>
      )}

      {tab === 'history' && (
        <div className="no-print flex items-center gap-3">
          <label className="text-sm text-slate-400" htmlFor="employee">
            Employee
          </label>
          <select
            id="employee"
            value={empNo}
            onChange={(e) => setEmpNo(e.target.value)}
            className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="">Select an employee...</option>
            {employees.map((e) => (
              <option key={e.empno} value={e.empno}>
                {e.empno} — {e.firstname} {e.lastname}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="print-area overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/50">
        <div className="border-b border-white/10 px-4 py-4">
          <h2 className="text-lg font-bold">{TITLES[tab]}</h2>
          <p className="text-xs text-slate-400">
            Hope, Inc. ERP · Generated {new Date().toLocaleString()}
            {tab === 'history' && selected
              ? ` · ${selected.empno} ${selected.firstname} ${selected.lastname}`
              : ''}
          </p>
        </div>

        {loading ? (
          <p className="px-4 py-6 text-center text-slate-400">Loading...</p>
        ) : tab === 'products' ? (
          <table className="w-full text-sm">
            <thead className="bg-white/5">
              <tr>
                <Th>Prod Code</Th>
                <Th>Description</Th>
                <Th>Unit</Th>
                <Th>Current Price</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {productRows.length === 0 ? (
                <Empty cols={4} text="No products found." />
              ) : (
                productRows.map((p) => (
                  <tr key={p.prodcode}>
                    <td className="px-4 py-3 font-semibold">{p.prodcode}</td>
                    <td className="px-4 py-3">{dash(p.description)}</td>
                    <td className="px-4 py-3">{dash(p.unit)}</td>
                    <td className="px-4 py-3">{money(p.price)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : tab === 'active' || tab === 'all' ? (
          <table className="w-full text-sm">
            <thead className="bg-white/5">
              <tr>
                <Th>Emp No</Th>
                <Th>Last Name</Th>
                <Th>First Name</Th>
                <Th>Gender</Th>
                <Th>Birth Date</Th>
                <Th>Hire Date</Th>
                {tab === 'all' && <Th>Sep Date</Th>}
                {tab === 'all' && <Th>Status</Th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {employeeList.length === 0 ? (
                <Empty cols={tab === 'all' ? 8 : 6} text="No employees found." />
              ) : (
                employeeList.map((e) => (
                  <tr key={e.empno}>
                    <td className="px-4 py-3 font-semibold">{e.empno}</td>
                    <td className="px-4 py-3">{dash(e.lastname)}</td>
                    <td className="px-4 py-3">{dash(e.firstname)}</td>
                    <td className="px-4 py-3">{dash(e.gender)}</td>
                    <td className="px-4 py-3">{dash(e.birthdate)}</td>
                    <td className="px-4 py-3">{dash(e.hiredate)}</td>
                    {tab === 'all' && <td className="px-4 py-3">{dash(e.sepdate)}</td>}
                    {tab === 'all' && (
                      <td className="px-4 py-3">{e.sepdate ? 'Separated' : 'Active'}</td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-white/5">
              <tr>
                <Th>Eff Date</Th>
                <Th>Job</Th>
                <Th>Department</Th>
                <Th>Salary</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {!empNo ? (
                <Empty cols={4} text="Select an employee to view job history." />
              ) : historyLoading ? (
                <Empty cols={4} text="Loading..." />
              ) :shownHistory.length === 0 ? (
                <Empty cols={4} text="No job history for this employee." />
              ) : (
                shownHistory.map((h) => (
                  <tr key={`${h.empno}-${h.jobcode}-${h.effdate}`}>
                    <td className="px-4 py-3">{h.effdate}</td>
                    <td className="px-4 py-3">{jobName(h.jobcode)}</td>
                    <td className="px-4 py-3">{deptName(h.deptcode)}</td>
                    <td className="px-4 py-3">{money(h.salary === null ? null : Number(h.salary))}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}