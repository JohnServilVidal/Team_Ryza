'use client'

import { useState } from 'react'

export type EmployeeValues = {
  lastname: string
  firstname: string
  gender: string
  birthdate: string
  hiredate: string
  sepdate: string
}

// Ayon sa employee table: lastname/firstname varchar(15), gender char(1) M/F
export const LIMITS = { lastname: 15, firstname: 15 }

type Props = {
  open: boolean
  editing: boolean
  empno: string // ipinapakita lang; auto-generated sa add
  initial: EmployeeValues
  saving: boolean
  onSubmit: (values: EmployeeValues) => void
  onCancel: () => void
}

type Errors = Partial<Record<keyof EmployeeValues, string>>

export default function EmployeeForm({
  open,
  editing,
  empno,
  initial,
  saving,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<EmployeeValues>(initial)
  const [errors, setErrors] = useState<Errors>({})

  if (!open) return null

  const today = new Date().toISOString().slice(0, 10)

  function validate(v: EmployeeValues): Errors {
    const e: Errors = {}

    if (!v.lastname) e.lastname = 'Last name is required.'
    else if (v.lastname.length > LIMITS.lastname)
      e.lastname = `Maximum ${LIMITS.lastname} characters.`

    if (!v.firstname) e.firstname = 'First name is required.'
    else if (v.firstname.length > LIMITS.firstname)
      e.firstname = `Maximum ${LIMITS.firstname} characters.`

    if (v.gender !== 'M' && v.gender !== 'F') e.gender = 'Select M or F.'

    if (!v.birthdate) e.birthdate = 'Birth date is required.'
    else if (v.birthdate > today) e.birthdate = 'Birth date cannot be in the future.'

    if (!v.hiredate) e.hiredate = 'Hire date is required.'
    else if (v.birthdate && v.hiredate < v.birthdate)
      e.hiredate = 'Hire date cannot be earlier than the birth date.'

    // Sep date ay optional, pero hindi puwedeng mas maaga sa hire date
    if (v.sepdate && v.hiredate && v.sepdate < v.hiredate)
      e.sepdate = 'Separation date cannot be earlier than the hire date.'

    return e
  }

  function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault()
    const cleaned: EmployeeValues = {
      lastname: values.lastname.trim(),
      firstname: values.firstname.trim(),
      gender: values.gender,
      birthdate: values.birthdate,
      hiredate: values.hiredate,
      sepdate: values.sepdate,
    }
    const found = validate(cleaned)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    onSubmit(cleaned)
  }

  const input = (hasError?: string) =>
    `mt-1 w-full rounded-lg border bg-slate-950 p-2.5 text-sm text-white focus:outline-none ${
      hasError ? 'border-rose-500' : 'border-slate-800 focus:border-emerald-500'
    }`

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-md space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
      >
        <h2 className="text-xl font-bold">{editing ? 'Edit Employee' : 'Add New Employee'}</h2>

        <div>
          <label className="text-xs text-slate-400">Employee No.</label>
          <input
            disabled
            value={editing ? empno : 'Auto-generated'}
            readOnly
            className={`${input()} disabled:opacity-50`}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400">Last Name</label>
            <input
              maxLength={LIMITS.lastname}
              value={values.lastname}
              onChange={(e) => setValues({ ...values, lastname: e.target.value })}
              className={input(errors.lastname)}
            />
            {errors.lastname && <p className="mt-1 text-xs text-rose-400">{errors.lastname}</p>}
          </div>
          <div>
            <label className="text-xs text-slate-400">First Name</label>
            <input
              maxLength={LIMITS.firstname}
              value={values.firstname}
              onChange={(e) => setValues({ ...values, firstname: e.target.value })}
              className={input(errors.firstname)}
            />
            {errors.firstname && <p className="mt-1 text-xs text-rose-400">{errors.firstname}</p>}
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400">Gender</label>
          <select
            value={values.gender}
            onChange={(e) => setValues({ ...values, gender: e.target.value })}
            className={input(errors.gender)}
          >
            <option value="">-- Select --</option>
            <option value="M">M</option>
            <option value="F">F</option>
          </select>
          {errors.gender && <p className="mt-1 text-xs text-rose-400">{errors.gender}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-400">Birth Date</label>
            <input
              type="date"
              max={today}
              value={values.birthdate}
              onChange={(e) => setValues({ ...values, birthdate: e.target.value })}
              className={input(errors.birthdate)}
            />
            {errors.birthdate && <p className="mt-1 text-xs text-rose-400">{errors.birthdate}</p>}
          </div>
          <div>
            <label className="text-xs text-slate-400">Hire Date</label>
            <input
              type="date"
              value={values.hiredate}
              onChange={(e) => setValues({ ...values, hiredate: e.target.value })}
              className={input(errors.hiredate)}
            />
            {errors.hiredate && <p className="mt-1 text-xs text-rose-400">{errors.hiredate}</p>}
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400">Separation Date (optional)</label>
          <input
            type="date"
            value={values.sepdate}
            onChange={(e) => setValues({ ...values, sepdate: e.target.value })}
            className={input(errors.sepdate)}
          />
          {errors.sepdate && <p className="mt-1 text-xs text-rose-400">{errors.sepdate}</p>}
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
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : editing ? 'Update Employee' : 'Save Employee'}
          </button>
        </div>
      </form>
    </div>
  )
}
