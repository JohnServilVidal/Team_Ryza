'use client'

import { useState } from 'react'

export type SaleValues = {
  transno: string
  salesdate: string
  custno: string
  empno: string
}

export type CustomerOption = { custno: string; custname: string | null }
export type EmployeeOption = { empno: string; firstname: string | null; lastname: string | null }

type Props = {
  open: boolean
  editing: boolean
  initial: SaleValues
  customers: CustomerOption[]
  employees: EmployeeOption[]
  saving: boolean
  onSubmit: (values: SaleValues) => void
  onCancel: () => void
}

type Errors = Partial<Record<keyof SaleValues, string>>

export default function SaleHeaderForm({
  open, editing, initial, customers, employees, saving, onSubmit, onCancel,
}: Props) {
  const [values, setValues] = useState<SaleValues>(initial)
  const [errors, setErrors] = useState<Errors>({})

  if (!open) return null

  function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault()
    const e: Errors = {}
    if (!values.salesdate) e.salesdate = 'Sales date is required.'
    if (!values.custno) e.custno = 'Select a customer.'
    if (!values.empno) e.empno = 'Select a salesperson.'
    setErrors(e)
    if (Object.keys(e).length > 0) return
    onSubmit(values)
  }

  const field = (err?: string) =>
    `mt-1 w-full rounded-lg border bg-slate-950 p-2.5 text-sm text-white focus:outline-none ${
      err ? 'border-rose-500' : 'border-slate-800 focus:border-emerald-500'
    }`

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-md space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
      >
        <div>
          <h2 className="text-xl font-bold">{editing ? 'Edit Sale' : 'New Sale'}</h2>
          <p className="text-xs text-slate-500">Transaction header</p>
        </div>

        <div>
          <label className="text-xs text-slate-400">Transaction No.</label>
          <input
            readOnly
            disabled
            value={values.transno}
            className={`${field()} opacity-60`}
          />
        </div>

        <div>
          <label className="text-xs text-slate-400">Sales Date</label>
          <input
            type="date"
            value={values.salesdate}
            onChange={(e) => setValues({ ...values, salesdate: e.target.value })}
            className={field(errors.salesdate)}
          />
          {errors.salesdate && <p className="mt-1 text-xs text-rose-400">{errors.salesdate}</p>}
        </div>

        <div>
          <label className="text-xs text-slate-400">Customer</label>
          <select
            value={values.custno}
            onChange={(e) => setValues({ ...values, custno: e.target.value })}
            className={field(errors.custno)}
          >
            <option value="">-- Select customer --</option>
            {customers.map((c) => (
              <option key={c.custno} value={c.custno}>
                {c.custno} — {c.custname}
              </option>
            ))}
          </select>
          {errors.custno && <p className="mt-1 text-xs text-rose-400">{errors.custno}</p>}
        </div>

        <div>
          <label className="text-xs text-slate-400">Employee (Salesperson)</label>
          <select
            value={values.empno}
            onChange={(e) => setValues({ ...values, empno: e.target.value })}
            className={field(errors.empno)}
          >
            <option value="">-- Select salesperson --</option>
            {employees.map((m) => (
              <option key={m.empno} value={m.empno}>
                {m.empno} — {m.firstname} {m.lastname}
              </option>
            ))}
          </select>
          {errors.empno && <p className="mt-1 text-xs text-rose-400">{errors.empno}</p>}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Sale'}
          </button>
        </div>
      </form>
    </div>
  )
}