import { useState } from 'react'
import { X } from 'lucide-react'
import { validateCustomer } from '../lib/customers.js'

const inputCls = 'min-h-[48px] w-full rounded-lg border border-line bg-white px-3 text-base'

// customer = null means "add new"; otherwise we are editing that customer.
export default function CustomerForm({ customer, onSave, onClose }) {
  const isNew = !customer
  const [form, setForm] = useState({
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    address: customer?.address ?? '',
  })
  const [error, setError] = useState('')

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function handleSubmit(e) {
    e.preventDefault()
    const result = validateCustomer(form)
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
          <h2 className="text-lg font-bold">{isNew ? 'Add customer' : 'Edit customer'}</h2>
          <button onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-canvas">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 overflow-y-auto p-4">
          <div>
            <label htmlFor="c-name" className="mb-1 block text-sm font-medium">Full name *</label>
            <input id="c-name" className={inputCls} value={form.name} onChange={set('name')} autoFocus />
          </div>

          <div>
            <label htmlFor="c-phone" className="mb-1 block text-sm font-medium">Phone number *</label>
            <input id="c-phone" type="tel" inputMode="tel" placeholder="0300 1234567" className={inputCls}
              value={form.phone} onChange={set('phone')} />
          </div>

          <div>
            <label htmlFor="c-addr" className="mb-1 block text-sm font-medium">Address (optional)</label>
            <textarea id="c-addr" rows={2} className={`${inputCls} py-2`}
              value={form.address} onChange={set('address')} />
          </div>

          {!isNew && (
            <div className="rounded-lg bg-canvas p-3 text-sm text-ink-soft">
              Purchases, payments and balance update automatically from sales and payments. They cannot be typed in here.
            </div>
          )}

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