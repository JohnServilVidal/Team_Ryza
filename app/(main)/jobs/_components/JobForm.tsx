'use client'

import { useState } from 'react'

export type JobValues = {
  jobcode: string
  jobdesc: string
}

// Palitan ayon sa column limits ng job table sa Supabase
export const LIMITS = { jobcode: 5, jobdesc: 50 }

type Props = {
  open: boolean
  editing: boolean
  initial: JobValues
  existingCodes: string[]
  saving: boolean
  onSubmit: (values: JobValues) => void
  onCancel: () => void
}

type Errors = Partial<Record<keyof JobValues, string>>

export default function JobForm({
  open,
  editing,
  initial,
  existingCodes,
  saving,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<JobValues>(initial)
  const [errors, setErrors] = useState<Errors>({})

  if (!open) return null

  function validate(v: JobValues): Errors {
    const e: Errors = {}
    if (!editing) {
      if (!/^[A-Z0-9]{2,5}$/.test(v.jobcode))
        e.jobcode = 'Use 2 to 5 letters or numbers (e.g. CLK1).'
      else if (existingCodes.some((c) => c.toLowerCase() === v.jobcode.toLowerCase()))
        e.jobcode = 'That job code already exists.'
    }
    if (!v.jobdesc) e.jobdesc = 'Job description is required.'
    else if (v.jobdesc.length > LIMITS.jobdesc)
      e.jobdesc = `Maximum ${LIMITS.jobdesc} characters.`
    return e
  }

  function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault()
    const cleaned: JobValues = {
      jobcode: values.jobcode.trim().toUpperCase(),
      jobdesc: values.jobdesc.trim(),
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
        <h2 className="text-xl font-bold">{editing ? 'Edit Job' : 'Add New Job'}</h2>

        <div>
          <label className="text-xs text-slate-400">Job Code</label>
          <input
            disabled={editing}
            maxLength={LIMITS.jobcode}
            value={values.jobcode}
            onChange={(e) => setValues({ ...values, jobcode: e.target.value })}
            className={`${input(errors.jobcode)} disabled:opacity-50`}
          />
          {errors.jobcode && <p className="mt-1 text-xs text-rose-400">{errors.jobcode}</p>}
        </div>

        <div>
          <label className="text-xs text-slate-400">Description</label>
          <input
            maxLength={LIMITS.jobdesc}
            value={values.jobdesc}
            onChange={(e) => setValues({ ...values, jobdesc: e.target.value })}
            className={input(errors.jobdesc)}
          />
          {errors.jobdesc && <p className="mt-1 text-xs text-rose-400">{errors.jobdesc}</p>}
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
            {saving ? 'Saving...' : editing ? 'Update Job' : 'Save Job'}
          </button>
        </div>
      </form>
    </div>
  )
}