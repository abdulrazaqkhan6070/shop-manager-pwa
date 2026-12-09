import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { STARTER_CATEGORIES, validateProduct } from '../lib/products.js'

const inputCls = 'min-h-[48px] w-full rounded-lg border border-line bg-white px-3 text-base'

function Field({ label, htmlFor, hint, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-faint">{hint}</p>}
    </div>
  )
}

// product = null means "add new"; otherwise we are editing that product.
// suggestions = categories this shop already uses (optional).
export default function ProductForm({ product, suggestions = [], onSave, onClose }) {
  const isNew = !product
  const [form, setForm] = useState({
    name: product?.name ?? '',
    category: product?.category ?? '',
    brand: product?.brand ?? '',
    model: product?.model ?? '',
    purchasePrice: product?.purchasePrice ?? '',
    sellingPrice: product?.sellingPrice ?? '',
    quantity: '',
    lowStockThreshold: product?.lowStockThreshold ?? 5,
    description: product?.description ?? '',
  })
  const [error, setError] = useState('')

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // The shop's own categories first, then the generic starter ones (no repeats).
  const options = useMemo(() => {
    const seen = new Set()
    const list = []
    for (const c of [...suggestions, ...STARTER_CATEGORIES]) {
      const key = String(c).trim().toLowerCase()
      if (key && !seen.has(key)) {
        seen.add(key)
        list.push(String(c).trim())
      }
    }
    return list
  }, [suggestions])

  function handleSubmit(e) {
    e.preventDefault()
    const result = validateProduct(form, { isNew })
    if (result.error) {
      setError(result.error)
      return
    }
    onSave(result.data)
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 md:items-center md:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl bg-white md:rounded-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-lg font-bold">{isNew ? 'Add product' : 'Edit product'}</h2>
          <button onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-canvas">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 overflow-y-auto p-4">
          <Field label="Product name *" htmlFor="p-name">
            <input id="p-name" className={inputCls} value={form.name} onChange={set('name')} />
          </Field>

          <Field label="Category *" htmlFor="p-cat" hint="Type your own, or tap one below.">
            <input
              id="p-cat"
              className={inputCls}
              value={form.category}
              onChange={set('category')}
              placeholder="e.g. General"
              autoComplete="off"
              maxLength={40}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {options.slice(0, 12).map((c) => {
                const active = form.category.trim().toLowerCase() === c.toLowerCase()
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, category: c }))}
                    className={`min-h-[36px] rounded-full border px-3 text-sm font-medium ${
                      active ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:bg-canvas'
                    }`}
                  >
                    {c}
                  </button>
                )
              })}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Brand" htmlFor="p-brand">
              <input id="p-brand" className={inputCls} value={form.brand} onChange={set('brand')} />
            </Field>
            <Field label="Model" htmlFor="p-model">
              <input id="p-model" className={inputCls} value={form.model} onChange={set('model')} />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Purchase price (Rs.) *" htmlFor="p-buy">
              <input id="p-buy" type="number" inputMode="decimal" min="0" className={inputCls}
                value={form.purchasePrice} onChange={set('purchasePrice')} />
            </Field>
            <Field label="Selling price (Rs.) *" htmlFor="p-sell">
              <input id="p-sell" type="number" inputMode="decimal" min="0" className={inputCls}
                value={form.sellingPrice} onChange={set('sellingPrice')} />
            </Field>
          </div>

          {isNew ? (
            <Field label="Opening stock (quantity) *" htmlFor="p-qty"
              hint="How many you have right now. Later, use “Add stock” when you buy more.">
              <input id="p-qty" type="number" inputMode="numeric" min="0" step="1" className={inputCls}
                value={form.quantity} onChange={set('quantity')} />
            </Field>
          ) : (
            <div className="rounded-lg bg-canvas p-3 text-sm text-ink-soft">
              Current stock: <b className="text-ink">{product.quantity}</b>. To change it, use “Add stock” on the product list.
            </div>
          )}

          <Field label="Low-stock alert at *" htmlFor="p-low"
            hint="You get a warning when stock falls to this number or below.">
            <input id="p-low" type="number" inputMode="numeric" min="0" step="1" className={inputCls}
              value={form.lowStockThreshold} onChange={set('lowStockThreshold')} />
          </Field>

          <Field label="Description (optional)" htmlFor="p-desc">
            <textarea id="p-desc" rows={2} className={`${inputCls} py-2`}
              value={form.description} onChange={set('description')} />
          </Field>

          {error && <p role="alert" className="rounded-lg bg-bad-light p-3 text-sm text-bad">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button type="submit" className="btn-primary flex-1">Save</button>
          </div>
        </form>
      </div>
    </div>
  )
}