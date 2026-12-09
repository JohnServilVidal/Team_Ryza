'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { toast } from 'sonner'
import { useConfirm } from '@/app/components/NotifyProvider'

type PriceRow = {
  effdate: string
  prodcode: string
  unitprice: number
  is_deleted: boolean
  stamp: string | null
}

type Props = {
  open: boolean
  prodcode: string
  productName: string
  isAdmin: boolean
  can: (code: string) => boolean
  email: string
  onClose: () => void
}

type FormValues = { effdate: string; unitprice: string }
type Errors = Partial<Record<keyof FormValues, string>>

const today = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD (local)

const friendlyError = (message: string, code?: string) =>
  code === '42501' || message.toLowerCase().includes('row-level security')
    ? 'You do not have permission to perform this action..'
    : code === '23505'
    ? 'A price for that effective date already exists (it may have been deleted). Pick another date or ask an admin to restore it.'
    : message

export default function PriceHistoryModal({
  open,
  prodcode,
  productName,
  isAdmin,
  can,
  email,
  onClose,
}: Props) {
  const supabase = useMemo(() => createClient(), [])
  const confirm = useConfirm()

  const [rows, setRows] = useState<PriceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // null = form hidden, 'new' = adding, otherwise the original effdate being edited
  const [mode, setMode] = useState<null | 'new' | string>(null)
  const [values, setValues] = useState<FormValues>({ effdate: today(), unitprice: '' })
  const [errors, setErrors] = useState<Errors>({})

  const stamp = (action: string) => `${action} ${email} ${new Date().toLocaleString()}`

  const fetchRows = useCallback(async () => {
    let q = supabase
      .from('pricehist')
      .select('*')
      .eq('prodcode', prodcode)
      .order('effdate', { ascending: false })
    if (!isAdmin) q = q.eq('is_deleted', false)

    const { data, error } = await q
    if (error) console.error('Error fetching price history:', error)
    else
      setRows(
        ((data as PriceRow[]) ?? []).map((r) => ({ ...r, unitprice: Number(r.unitprice) }))
      )
    setLoading(false)
  }, [supabase, prodcode, isAdmin])

 useEffect(() => {
  if (!open || !prodcode) return
  // eslint-disable-next-line react-hooks/set-state-in-effect
  fetchRows()
}, [open, prodcode, fetchRows])

  // Current price = pinakabagong effdate na hindi lalagpas ngayong araw (active lang)
  const currentDate = useMemo(() => {
    const t = today()
    const eligible = rows.filter((r) => !r.is_deleted && r.effdate <= t)
    return eligible.length ? eligible[0].effdate : null // naka-sort desc na
  }, [rows])

  const activeCount = rows.filter((r) => !r.is_deleted).length

  if (!open) return null

  const startAdd = () => {
    setValues({ effdate: today(), unitprice: '' })
    setErrors({})
    setMode('new')
  }

  const startEdit = (r: PriceRow) => {
    setValues({ effdate: r.effdate, unitprice: String(r.unitprice) })
    setErrors({})
    setMode(r.effdate)
  }

  function validate(v: FormValues): Errors {
    const e: Errors = {}
    if (!v.effdate) e.effdate = 'Effective date is required.'
    else if (isNaN(Date.parse(v.effdate))) e.effdate = 'Enter a valid date.'
    else if (rows.some((r) => r.effdate === v.effdate && r.effdate !== mode))
      e.effdate = 'A price already exists for that date.'

    if (v.unitprice === '') e.unitprice = 'Price is required.'
    else if (isNaN(Number(v.unitprice)) || Number(v.unitprice) < 0)
      e.unitprice = 'Price must be 0 or more.'
    else if (!/^\d+(\.\d{1,2})?$/.test(v.unitprice))
      e.unitprice = 'Use at most 2 decimal places.'
    return e
  }

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault()
    const cleaned = { effdate: values.effdate, unitprice: values.unitprice.trim() }
    const found = validate(cleaned)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSaving(true)
    const price = parseFloat(cleaned.unitprice)

    if (mode === 'new') {
      const { error } = await supabase.from('pricehist').insert([
        {
          prodcode,
          effdate: cleaned.effdate,
          unitprice: price,
          is_deleted: false,
          stamp: stamp('ADD'),
        },
      ])
      setSaving(false)
      if (error) return toast.error(friendlyError(error.message, error.code))
      toast.success('Price added successfully.')
    } else {
      const { error, count } = await supabase
        .from('pricehist')
        .update(
          { effdate: cleaned.effdate, unitprice: price, stamp: stamp('EDIT') },
          { count: 'exact' }
        )
        .eq('prodcode', prodcode)
        .eq('effdate', mode as string)
      setSaving(false)
      if (error) return toast.error(friendlyError(error.message, error.code))
      if (!count) return toast.error('You do not have permission to edit this price..')
      toast.success('Price updated successfully.')
    }

    setMode(null)
    fetchRows()
  }

  const handleDelete = async (r: PriceRow) => {
    if (activeCount <= 1) {
      return toast.error('A product must keep at least one price. Add another price first.')
    }
    const ok = await confirm({
      title: 'Delete price?',
      message: `Delete the price of ₱${r.unitprice.toFixed(2)} effective ${r.effdate}? An admin can restore it later.`,
    })
    if (!ok) return

    const { error, count } = await supabase
      .from('pricehist')
      .update({ is_deleted: true, stamp: stamp('DELETE') }, { count: 'exact' })
      .eq('prodcode', prodcode)
      .eq('effdate', r.effdate)

    if (error) return toast.error(friendlyError(error.message, error.code))
    if (!count) return toast.error('You do not have permission to delete this price..')
    toast.success('Price was deleted.')
    fetchRows()
  }

  const handleRestore = async (r: PriceRow) => {
    const { error, count } = await supabase
      .from('pricehist')
      .update({ is_deleted: false, stamp: stamp('RESTORE') }, { count: 'exact' })
      .eq('prodcode', prodcode)
      .eq('effdate', r.effdate)

    if (error) return toast.error(friendlyError(error.message, error.code))
    if (!count) return toast.error('Only admin can restore prices.')
    toast.success('Price was restored.')
    fetchRows()
  }

  const input = (hasError?: string) =>
    `mt-1 w-full rounded-lg border bg-slate-950 p-2.5 text-sm text-white focus:outline-none ${
      hasError ? 'border-rose-500' : 'border-slate-800 focus:border-emerald-500'
    }`

  const t = today()
  const colCount = isAdmin ? 5 : 3

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Price History</h2>
            <p className="text-sm text-slate-400">
              {productName} <span className="text-slate-600">({prodcode})</span>
            </p>
          </div>
          <div className="flex gap-2">
            {can('price.add') && mode === null && (
              <button
                onClick={startAdd}
                className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold hover:bg-blue-500"
              >
                + Add Price
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        </div>

        {mode !== null && (
          <form
            onSubmit={handleSave}
            noValidate
            className="space-y-4 rounded-lg border border-slate-800 bg-slate-950/50 p-4"
          >
            <h3 className="text-sm font-semibold">
              {mode === 'new' ? 'Add Price' : 'Edit Price'}
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-400">Effective Date</label>
                <input
                  type="date"
                  value={values.effdate}
                  onChange={(e) => setValues({ ...values, effdate: e.target.value })}
                  className={input(errors.effdate)}
                />
                {errors.effdate && (
                  <p className="mt-1 text-xs text-rose-400">{errors.effdate}</p>
                )}
              </div>
              <div>
                <label className="text-xs text-slate-400">Unit Price (₱)</label>
                <input
                  inputMode="decimal"
                  value={values.unitprice}
                  onChange={(e) => setValues({ ...values, unitprice: e.target.value })}
                  className={input(errors.unitprice)}
                />
                {errors.unitprice && (
                  <p className="mt-1 text-xs text-rose-400">{errors.unitprice}</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMode(null)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50"
              >
                {saving ? 'Saving...' : mode === 'new' ? 'Save Price' : 'Update Price'}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-3">Effective Date</th>
                <th className="p-3">Unit Price</th>
                {isAdmin && <th className="p-3">Status</th>}
                {isAdmin && <th className="p-3">Stamp</th>}
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    Loading price history...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="p-4 text-center text-slate-500">
                    No prices yet for this product.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const isCurrent = !r.is_deleted && r.effdate === currentDate
                  const isScheduled = !r.is_deleted && r.effdate > t
                  return (
                    <tr
                      key={r.effdate}
                      className={r.is_deleted ? 'bg-amber-500/5' : 'hover:bg-slate-800/40'}
                    >
                      <td className="p-3 text-white">
                        {r.effdate}
                        {isCurrent && (
                          <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                            Current
                          </span>
                        )}
                        {isScheduled && (
                          <span className="ml-2 rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-300">
                            Scheduled
                          </span>
                        )}
                      </td>
                      <td className="p-3 font-semibold text-emerald-400">
                        ₱{r.unitprice.toFixed(2)}
                      </td>
                      {isAdmin && (
                        <td className="p-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              r.is_deleted
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-emerald-500/15 text-emerald-400'
                            }`}
                          >
                            {r.is_deleted ? 'Inactive' : 'Active'}
                          </span>
                        </td>
                      )}
                      {isAdmin && (
                        <td className="p-3 text-xs text-slate-500">{r.stamp || '—'}</td>
                      )}
                      <td className="whitespace-nowrap p-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {r.is_deleted ? (
                            isAdmin && (
                              <button
                                onClick={() => handleRestore(r)}
                                className="rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                              >
                                Restore
                              </button>
                            )
                          ) : (
                            <>
                              {can('price.edit') && (
                                <button
                                  onClick={() => startEdit(r)}
                                  className="rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-500"
                                >
                                  Edit
                                </button>
                              )}
                              {can('price.delete') && (
                                <button
                                  onClick={() => handleDelete(r)}
                                  className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500"
                                >
                                  Delete
                                </button>
                              )}
                              {!can('price.edit') && !can('price.delete') && (
                                <span className="text-slate-600">—</span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
