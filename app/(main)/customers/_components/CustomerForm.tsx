'use client'

import { useState } from 'react'

export type CustomerValues = {
  custno: string
  custname: string
  address: string
  payterm: string
}

export const TERMS = ['15D', '30D', '45D', '60D', 'COD']

// Palitan ayon sa column limits ng customer table sa Supabase
export const LIMITS = { custno: 5, custname: 100, address: 200 }

type Props = {
  open: boolean
  editing: boolean
  initial: CustomerValues
  existingNos: string[]
  saving: boolean
  onSubmit: (values: CustomerValues) => void
  onCancel: () => void
}

type Errors = Partial<Record<keyof CustomerValues, string>>

export default function CustomerForm({
  open,
  editing,
  initial,
  existingNos,
  saving,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<CustomerValues>(initial)
  const [errors, setErrors] = useState<Errors>({})

  if (!open) return null

  function validate(v: CustomerValues): Errors {
    const e: Errors = {}
    if (!editing) {
      if (!/^C\d{4}$/.test(v.custno)) e.custno = 'Use the format C0001.'
      else if (existingNos.some((n) => n.toLowerCase() === v.custno.toLowerCase()))
        e.custno = 'That customer number already exists.'
    }
    if (!v.custname) e.custname = 'Customer name is required.'
    else if (v.custname.length > LIMITS.custname)
      e.custname = `Maximum ${LIMITS.custname} characters.`
    if (!v.address) e.address = 'Address is required.'
    else if (v.address.length > LIMITS.address)
      e.address = `Maximum ${LIMITS.address} characters.`
    if (!TERMS.includes(v.payterm)) e.payterm = 'Select a valid pay term.'
    return e
  }

  function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault()
    const cleaned: CustomerValues = {
      custno: values.custno.trim().toUpperCase(),
      custname: values.custname.trim(),
      address: values.address.trim(),
      payterm: values.payterm,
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
        <h2 className="text-xl font-bold">{editing ? 'Edit Customer' : 'Add New Customer'}</h2>

        <div>
          <label className="text-xs text-slate-400">Customer No.</label>
          <input
            disabled={editing}
            maxLength={LIMITS.custno}
            value={values.custno}
            onChange={(e) => setValues({ ...values, custno: e.target.value })}
            className={`${input(errors.custno)} disabled:opacity-50`}
          />
          {errors.custno && <p className="mt-1 text-xs text-rose-400">{errors.custno}</p>}
        </div>

        <div>
          <label className="text-xs text-slate-400">Customer Name</label>
          <input
            maxLength={LIMITS.custname}
            value={values.custname}
            onChange={(e) => setValues({ ...values, custname: e.target.value })}
            className={input(errors.custname)}
          />
          {errors.custname && <p className="mt-1 text-xs text-rose-400">{errors.custname}</p>}
        </div>

        <div>
          <label className="text-xs text-slate-400">Address</label>
          <input
            maxLength={LIMITS.address}
            value={values.address}
            onChange={(e) => setValues({ ...values, address: e.target.value })}
            className={input(errors.address)}
          />
          {errors.address && <p className="mt-1 text-xs text-rose-400">{errors.address}</p>}
        </div>

        <div>
          <label className="text-xs text-slate-400">Pay Terms</label>
          <select
            value={values.payterm}
            onChange={(e) => setValues({ ...values, payterm: e.target.value })}
            className={input(errors.payterm)}
          >
            <option value="">-- Select --</option>
            {TERMS.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          {errors.payterm && <p className="mt-1 text-xs text-rose-400">{errors.payterm}</p>}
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
            {saving ? 'Saving...' : editing ? 'Update Customer' : 'Save Customer'}
          </button>
        </div>
      </form>
    </div>
  )
}