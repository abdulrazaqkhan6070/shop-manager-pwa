import { useState } from 'react'
import { X } from 'lucide-react'
import { validateRestock } from '../lib/products.js'
import { formatPKR } from '../lib/format.js'

const inputCls = 'min-h-[48px] w-full rounded-lg border border-line bg-white px-3 text-base'

export default function RestockForm({ product, onSave, onClose }) {
  const [form, setForm] = useState({
    quantity: '',
    unitCost: product.purchasePrice ?? '',
    supplier: '',
    note: '',
  })
  const [error, setError] = useState('')

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const qty = Number(form.quantity)
  const cost = Number(form.unitCost)
  const total = qty > 0 && cost >= 0 ? qty * cost : 0

  function handleSubmit(e) {
    e.preventDefault()
    const result = validateRestock(form)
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
          <div className="min-w-0">
            <h2 className="text-lg font-bold">Add stock</h2>
            <p className="truncate text-sm text-ink-soft">{product.name} · now {product.quantity} in stock</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-canvas">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="r-qty" className="mb-1 block text-sm font-medium">Quantity bought *</label>
              <input id="r-qty" type="number" inputMode="numeric" min="1" step="1" className={inputCls}
                value={form.quantity} onChange={set('quantity')} autoFocus />
            </div>
            <div>
              <label htmlFor="r-cost" className="mb-1 block text-sm font-medium">Cost per item (Rs.) *</label>
              <input id="r-cost" type="number" inputMode="decimal" min="0" className={inputCls}
                value={form.unitCost} onChange={set('unitCost')} />
            </div>
          </div>

          <div className="rounded-lg bg-canvas p-3 text-sm">
            Total cost: <b>{formatPKR(total)}</b>
          </div>

          <div>
            <label htmlFor="r-sup" className="mb-1 block text-sm font-medium">Supplier (optional)</label>
            <input id="r-sup" className={inputCls} value={form.supplier} onChange={set('supplier')} />
          </div>

          <div>
            <label htmlFor="r-note" className="mb-1 block text-sm font-medium">Note (optional)</label>
            <input id="r-note" className={inputCls} value={form.note} onChange={set('note')} />
          </div>

          {error && <p role="alert" className="rounded-lg bg-bad-light p-3 text-sm text-bad">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="btn-ghost flex-1">Cancel</button>
            <button type="submit" className="btn-primary flex-1">Add stock</button>
          </div>
        </form>
      </div>
    </div>
  )
}