'use client'

import { useState } from 'react'

type Props = {
  name: string
  empno: string
  hiredate: string | null // para hindi mas maaga ang sep date sa hire date
  initial: string // default na sep date (ngayong araw, o ang existing sepdate)
  saving: boolean
  onSubmit: (sepdate: string) => void
  onCancel: () => void
}

export default function SeparationDialog({
  name,
  empno,
  hiredate,
  initial,
  saving,
  onSubmit,
  onCancel,
}: Props) {
  const [sepdate, setSepdate] = useState(initial)
  const [error, setError] = useState('')

  function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault()
    if (!sepdate) return setError('Separation date is required.')
    if (hiredate && sepdate < hiredate)
      return setError('Separation date cannot be earlier than the hire date.')
    setError('')
    onSubmit(sepdate)
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="w-full max-w-sm space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl"
      >
        <div>
          <h2 className="text-xl font-bold">Delete Employee</h2>
          <p className="mt-1 text-sm text-slate-400">
            {name} <span className="text-slate-600">({empno})</span>
          </p>
          <p className="mt-2 text-xs text-slate-500">
            The employee is not erased. An admin can restore them later.
          </p>
        </div>

        <div>
          <label className="text-xs text-slate-400">Separation Date</label>
          <input
            type="date"
            min={hiredate ?? undefined}
            value={sepdate}
            onChange={(e) => setSepdate(e.target.value)}
            className={`mt-1 w-full rounded-lg border bg-slate-950 p-2.5 text-sm text-white focus:outline-none ${
              error ? 'border-rose-500' : 'border-slate-800 focus:border-emerald-500'
            }`}
          />
          {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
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
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold hover:bg-red-500 disabled:opacity-50"
          >
            {saving ? 'Deleting...' : 'Delete Employee'}
          </button>
        </div>
      </form>
    </div>
  )
}
