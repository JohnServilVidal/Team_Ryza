'use client'

import { useState } from 'react'

export type ProductValues = {
  name: string
  sku: string
  price: string
  stock: string
}

// Palitan ayon sa column limits ng products table sa Supabase
export const LIMITS = { name: 100, sku: 20 }

type Props = {
  open: boolean
  editing: boolean
  initial: ProductValues
  existingSkus: string[] // SKUs ng ibang products (hindi kasama ang sarili kapag nag-e-edit)
  saving: boolean
  onSubmit: (values: ProductValues) => void
  onCancel: () => void
}

type Errors = Partial<Record<keyof ProductValues, string>>

export default function ProductForm({
  open,
  editing,
  initial,
  existingSkus,
  saving,
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<ProductValues>(initial)
  const [errors, setErrors] = useState<Errors>({})

  if (!open) return null

  function validate(v: ProductValues): Errors {
    const e: Errors = {}

    if (!v.name) e.name = 'Product name is required.'
    else if (v.name.length > LIMITS.name) e.name = `Maximum ${LIMITS.name} characters.`

    if (!v.sku) e.sku = 'SKU is required.'
    else if (v.sku.length > LIMITS.sku) e.sku = `Maximum ${LIMITS.sku} characters.`
    else if (existingSkus.some((s) => s.toLowerCase() === v.sku.toLowerCase()))
      e.sku = 'That SKU already exists.'

    if (v.price === '') e.price = 'Price is required.'
    else if (isNaN(Number(v.price)) || Number(v.price) < 0) e.price = 'Price must be 0 or more.'
    else if (!/^\d+(\.\d{1,2})?$/.test(v.price)) e.price = 'Use at most 2 decimal places.'

    if (v.stock === '') e.stock = 'Stock is required.'
    else if (!/^\d+$/.test(v.stock)) e.stock = 'Stock must be a whole number, 0 or more.'

    return e
  }

  function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault()
    const cleaned: ProductValues = {
      name: values.name.trim(),
      sku: values.sku.trim().toUpperCase(),
      price: values.price.trim(),
      stock: values.stock.trim(),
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
        <h2 className="text-xl font-bold">{editing ? 'Edit Product' : 'Add New Product'}</h2>

        <div>
          <label className="text-xs text-slate-400">Product Name</label>
          <input
            maxLength={LIMITS.name}
            value={values.name}
            onChange={(e) => setValues({ ...values, name: e.target.value })}
            className={input(errors.name)}
          />
          {errors.name && <p className="mt-1 text-xs text-rose-400">{errors.name}</p>}
        </div>

        <div>
          <label className="text-xs text-slate-400">SKU</label>
          <input
            maxLength={LIMITS.sku}
            value={values.sku}
            onChange={(e) => setValues({ ...values, sku: e.target.value })}
            className={input(errors.sku)}
          />
          {errors.sku && <p className="mt-1 text-xs text-rose-400">{errors.sku}</p>}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-400">Price (₱)</label>
            <input
              inputMode="decimal"
              value={values.price}
              onChange={(e) => setValues({ ...values, price: e.target.value })}
              className={input(errors.price)}
            />
            {errors.price && <p className="mt-1 text-xs text-rose-400">{errors.price}</p>}
          </div>
          <div>
            <label className="text-xs text-slate-400">Stock</label>
            <input
              inputMode="numeric"
              value={values.stock}
              onChange={(e) => setValues({ ...values, stock: e.target.value })}
              className={input(errors.stock)}
            />
            {errors.stock && <p className="mt-1 text-xs text-rose-400">{errors.stock}</p>}
          </div>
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
            {saving ? 'Saving...' : editing ? 'Update Product' : 'Save Product'}
          </button>
        </div>
      </form>
    </div>
  )
}