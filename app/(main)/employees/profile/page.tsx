'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Briefcase, Calendar, Building2, UserCheck, Printer } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'

type Employee = {
  empno: string
  lastname: string | null
  firstname: string | null
  gender: string | null
  birthdate: string | null
  hiredate: string | null
  sepdate: string | null
}

type HistoryItem = {
  empno: string
  jobcode: string
  effdate: string
  salary: number | null
  deptcode: string | null
}

type Job = {
  jobcode: string
  jobdesc: string | null
}

type Dept = {
  deptcode: string
  deptname: string | null
}

const dash = (v: string | null | undefined) => v || '—'

const money = (n: number | null) =>
  n === null || Number.isNaN(n)
    ? '—'
    : '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function EmployeeProfilePage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])

  const [role, setRole] = useState<string | null>(null)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [jobs, setJobs] = useState<Job[]>([])
  const [depts, setDepts] = useState<Dept[]>([])
  const [selectedEmpNo, setSelectedEmpNo] = useState<string>('')
  const [timeline, setTimeline] = useState<HistoryItem[]>([])

  const [loading, setLoading] = useState(true)
  const [timelineLoading, setTimelineLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.replace('/login')
        return
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      setRole(profile?.role ?? 'staff')

      const [empRes, jobRes, deptRes] = await Promise.all([
        supabase
          .from('employee_active')
          .select('empno, lastname, firstname, gender, birthdate, hiredate, sepdate')
          .order('empno'),
        supabase.from('job').select('jobcode, jobdesc'),
        supabase.from('department').select('deptcode, deptname'),
      ])

      const firstError = empRes.error || jobRes.error || deptRes.error
      if (firstError) {
        setError(firstError.message)
      }

      const empList = (empRes.data as Employee[]) ?? []
      setEmployees(empList)
      setJobs((jobRes.data as Job[]) ?? [])
      setDepts((deptRes.data as Dept[]) ?? [])

            if (empList.length > 0) {
        // Kung galing sa Employees list (?empno=00005), iyon ang unang piliin
        const wanted = new URLSearchParams(window.location.search).get('empno')
        const match = empList.find((e) => e.empno === wanted)
        setSelectedEmpNo(match ? match.empno : empList[0].empno)
      }
      
      setLoading(false)
    }

    init()
  }, [supabase, router])

  useEffect(() => {
    if (!selectedEmpNo) return

    let active = true

    async function loadTimeline() {
      setTimelineLoading(true)
      setError(null)

      const { data, error: histError } = await supabase
        .from('jobhistory_active')
        .select('empno, jobcode, effdate, salary, deptcode')
        .eq('empno', selectedEmpNo)
        .order('effdate', { ascending: false })

      if (!active) return

      if (histError) {
        setError(histError.message)
        setTimeline([])
      } else {
        setTimeline((data as HistoryItem[]) ?? [])
      }

      setTimelineLoading(false)
    }

    void loadTimeline()

    return () => {
      active = false
    }
  }, [selectedEmpNo, supabase])


  const selectedEmployee = useMemo(
    () => employees.find((e) => e.empno === selectedEmpNo) ?? null,
    [employees, selectedEmpNo]
  )

  const getJobLabel = (code: string) => {
    const found = jobs.find((j) => j.jobcode === code)
    return found?.jobdesc ? `${code} — ${found.jobdesc}` : code
  }

  const getDeptLabel = (code: string | null) => {
    if (!code) return '—'
    const found = depts.find((d) => d.deptcode === code)
    return found?.deptname ? `${code} — ${found.deptname}` : code
  }

  const canViewSalary = role === 'admin' || role === 'super_admin'

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-10">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Employee Profile &amp; Job Timeline</h1>
          <p className="text-sm text-slate-400">
            View employee details, employment status, and chronological job history.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
        >
          <Printer size={16} />
          Print Profile
        </button>
      </div>

      {/* Employee Selector */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-slate-900/50 p-4">
        <label htmlFor="emp-select" className="text-sm font-medium text-slate-300">
          Select Employee:
        </label>
        <select
          id="emp-select"
          value={selectedEmpNo}
          onChange={(e) => {
  setSelectedEmpNo(e.target.value)
  setTimeline([])
}}
          disabled={loading || employees.length === 0}
          className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
        >
          {employees.length === 0 ? (
            <option value="">No active employees found</option>
          ) : (
            employees.map((emp) => (
              <option key={emp.empno} value={emp.empno}>
                {emp.empno} — {dash(emp.firstname)} {dash(emp.lastname)}
              </option>
            ))
          )}
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          Error loading employee data: {error}
        </div>
      )}

      {/* Employee Profile Card */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <UserCheck className="text-emerald-400" size={20} />
            <h2 className="text-lg font-bold">Employee Profile</h2>
          </div>

          {selectedEmployee && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                selectedEmployee.sepdate
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-400'
              }`}
            >
              {selectedEmployee.sepdate ? 'Separated' : 'Active'}
            </span>
          )}
        </div>

        {loading ? (
          <p className="py-4 text-sm text-slate-400">Loading employee profile...</p>
        ) : !selectedEmployee ? (
          <p className="py-4 text-sm text-slate-400">No employee selected.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-white/5 p-4">
              <p className="text-xs uppercase text-slate-400">Employee No.</p>
              <p className="mt-1 font-semibold text-white">{selectedEmployee.empno}</p>
            </div>
            <div className="rounded-xl bg-white/5 p-4">
              <p className="text-xs uppercase text-slate-400">Full Name</p>
              <p className="mt-1 font-semibold text-white">
                {dash(selectedEmployee.firstname)} {dash(selectedEmployee.lastname)}
              </p>
            </div>
            <div className="rounded-xl bg-white/5 p-4">
              <p className="text-xs uppercase text-slate-400">Gender</p>
              <p className="mt-1 text-slate-200">{dash(selectedEmployee.gender)}</p>
            </div>
            <div className="rounded-xl bg-white/5 p-4">
              <p className="text-xs uppercase text-slate-400">Birth Date</p>
              <p className="mt-1 text-slate-200">{dash(selectedEmployee.birthdate)}</p>
            </div>
            <div className="rounded-xl bg-white/5 p-4">
              <p className="text-xs uppercase text-slate-400">Hire Date</p>
              <p className="mt-1 text-slate-200">{dash(selectedEmployee.hiredate)}</p>
            </div>
            <div className="rounded-xl bg-white/5 p-4">
              <p className="text-xs uppercase text-slate-400">Separation Date</p>
              <p className="mt-1 text-slate-200">{dash(selectedEmployee.sepdate)}</p>
            </div>
          </div>
        )}
      </div>

      {/* Job Timeline Section */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-6">
        <div className="mb-6 flex items-center gap-2 border-b border-white/10 pb-4">
          <Briefcase className="text-emerald-400" size={20} />
          <h2 className="text-lg font-bold">Job Timeline</h2>
        </div>

        {timelineLoading ? (
          <p className="py-4 text-sm text-slate-400">Loading job timeline...</p>
        ) : timeline.length === 0 ? (
          <p className="py-4 text-sm text-slate-400">
            No job history records found for this employee.
          </p>
        ) : (
          <ol className="relative space-y-6 border-l border-emerald-500/30 pl-6">
            {timeline.map((item, idx) => (
              <li
                key={`${item.empno}-${item.jobcode}-${item.effdate}-${idx}`}
                className="relative"
              >
                <span className="absolute -left-[31px] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-slate-900 bg-emerald-400" />

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-base font-semibold text-white">
                      {getJobLabel(item.jobcode)}
                    </p>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-950 px-2.5 py-1 text-xs text-slate-300">
                      <Calendar size={13} className="text-emerald-400" />
                      Effective: {item.effdate}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-6 text-sm text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 size={14} className="text-slate-400" />
                      {getDeptLabel(item.deptcode)}
                    </span>

                    {canViewSalary && (
                      <span className="font-medium text-emerald-400">
                        Salary: {money(item.salary === null ? null : Number(item.salary))}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}