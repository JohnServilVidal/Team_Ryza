'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/utils/supabase/client'

type Sale = { transno: string; salesdate: string | null; custno: string | null }
type Detail = { transno: string; quantity: number; price: number }
type Pay = { orno: string; transno: string; paydate: string; amount: number }

const money = (n: number) =>
  '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const round2 = (n: number) => Math.round(n * 100) / 100
const makeOrNo = () => `OR${Date.now().toString().slice(-6)}`
export default function PaymentsPage() {
  const supabase = useMemo(() => createClient(), [])

  const [sales, setSales] = useState<Sale[]>([])
  const [details, setDetails] = useState<Detail[]>([])
  const [payments, setPayments] = useState<Pay[]>([])
  const [loading, setLoading] = useState(true)

  const [transno, setTransno] = useState('')
  const [orno, setOrno] = useState('')
  const [paydate, setPaydate] = useState('')
  const [amount, setAmount] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)

  const load = useCallback(async () => {
    const [s, d, p] = await Promise.all([
      supabase
        .from('sales')
        .select('transno, salesdate, custno')
        .eq('is_deleted', false)
        .order('salesdate', { ascending: false }),
      supabase.from('salesdetail').select('transno, quantity, price'),
      supabase
        .from('payment_active')
        .select('orno, transno, paydate, amount')
        .order('paydate', { ascending: false }),
    ])
    const firstError = s.error || d.error || p.error
    if (firstError) setMessage({ type: 'error', text: firstError.message })
    setSales((s.data as Sale[]) ?? [])
    setDetails((d.data as Detail[]) ?? [])
    setPayments((p.data as Pay[]) ?? [])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
  let active = true
  Promise.resolve().then(() => {
    if (active) load()
  })
  return () => {
    active = false
  }
}, [load])

 
  // total, paid, and balance per transaction
  const rows = useMemo(
    () =>
      sales.map((s) => {
        const total = details
          .filter((x) => x.transno === s.transno)
          .reduce((sum, x) => sum + Number(x.quantity) * Number(x.price), 0)
        const paid = payments
          .filter((x) => x.transno === s.transno)
          .reduce((sum, x) => sum + Number(x.amount), 0)
        return { ...s, total: round2(total), paid: round2(paid), balance: round2(total - paid) }
      }),
    [sales, details, payments]
  )

  const selected = rows.find((r) => r.transno === transno)
  const history = payments.filter((p) => p.transno === transno)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)

    if (!selected) {
      setMessage({ type: 'error', text: 'Please select a transaction.' })
      return
    }
    const value = round2(Number(amount))
    if (!value || value <= 0) {
      setMessage({ type: 'error', text: 'Amount must be greater than 0.' })
      return
    }
    if (value > selected.balance) {
      setMessage({
        type: 'error',
        text: `Amount cannot exceed the balance of ${money(selected.balance)}.`,
      })
      return
    }

    setSaving(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const now = new Date()
    const receipt = orno.trim() || makeOrNo()

    const { error } = await supabase.from('payment').insert([
      {
        orno: receipt,
        transno: selected.transno,
        paydate: paydate || now.toLocaleDateString('en-CA'),
        amount: value,
        is_deleted: false,
        stamp: `ADD ${user?.email ?? 'system'} ${now.toLocaleString()}`,
      },
    ])
    setSaving(false)

    if (error) {
      setMessage({ type: 'error', text: error.message })
      return
    }
    setMessage({ type: 'ok', text: `Payment ${receipt} of ${money(value)} recorded.` })
    setOrno('')
    setAmount('')
    setPaydate('')
    await load()
  }

  const inputClass =
    'w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500'

  return (
            <div className="min-h-screen bg-slate-950 text-white">
            <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-10">
      <div>
        <h1 className="text-3xl font-bold">Record Payment</h1>
        <p className="text-sm text-slate-400">Record a payment against a sales transaction.</p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/50 p-5"
      >
        <div>
          <label className="mb-1 block text-xs text-slate-400" htmlFor="transno">
            Transaction
          </label>
          <select
            id="transno"
            value={transno}
            onChange={(e) => {
              setTransno(e.target.value)
              setMessage(null)
            }}
            className={inputClass}
          >
            <option value="">-- Select a transaction --</option>
            {rows.map((r) => (
              <option key={r.transno} value={r.transno}>
                {r.transno} · {r.custno ?? '—'} · Balance {money(r.balance)}
              </option>
            ))}
          </select>
        </div>

        {selected && (
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div className="rounded-lg bg-white/5 p-3">
              <p className="text-xs text-slate-400">Total</p>
              <p className="font-semibold">{money(selected.total)}</p>
            </div>
            <div className="rounded-lg bg-white/5 p-3">
              <p className="text-xs text-slate-400">Paid</p>
              <p className="font-semibold text-emerald-400">{money(selected.paid)}</p>
            </div>
            <div className="rounded-lg bg-white/5 p-3">
              <p className="text-xs text-slate-400">Balance</p>
              <p className="font-semibold text-amber-400">{money(selected.balance)}</p>
            </div>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400" htmlFor="orno">
              OR No. (optional)
            </label>
            <input
              id="orno"
              value={orno}
              onChange={(e) => setOrno(e.target.value)}
              placeholder="Auto-generated if blank"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400" htmlFor="paydate">
              Payment Date
            </label>
            <input
              id="paydate"
              type="date"
              value={paydate}
              onChange={(e) => setPaydate(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400" htmlFor="amount">
              Amount
            </label>
            <input
              id="amount"
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className={inputClass}
            />
          </div>
        </div>

        {message && (
          <p
            className={`rounded-lg p-3 text-sm ${
              message.type === 'ok'
                ? 'bg-emerald-500/10 text-emerald-300'
                : 'bg-red-500/10 text-red-300'
            }`}
          >
            {message.text}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || loading}
          className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Record Payment'}
        </button>
      </form>

      {selected && (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/50">
          <div className="border-b border-white/10 px-4 py-3">
            <h2 className="font-bold">Payments for {selected.transno}</h2>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-white/5 text-left text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">OR No.</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
                    No payments yet.
                  </td>
                </tr>
              ) : (
                history.map((p) => (
                  <tr key={p.orno}>
                    <td className="px-4 py-3 font-semibold">{p.orno}</td>
                    <td className="px-4 py-3">{p.paydate}</td>
                    <td className="px-4 py-3">{money(Number(p.amount))}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
            )}
      </div>
    </div>
  )
}