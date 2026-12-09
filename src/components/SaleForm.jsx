import { useMemo, useState } from 'react'
import { X, Trash2, Loader2 } from 'lucide-react'
import { PAYMENT_METHODS, computeTotals, validateSale } from '../lib/sales.js'
import { formatPKR, todayKey } from '../lib/format.js'

const inputCls = 'min-h-[48px] w-full rounded-lg border border-line bg-white px-3 text-base'

export default function SaleForm({ products, customers, busy, serverError, onSubmit, onClose }) {
  const [customerId, setCustomerId] = useState('')
  const [items, setItems] = useState([])
  const [discount, setDiscount] = useState('')
  const [received, setReceived] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Cash')
  const [dueDate, setDueDate] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const productsById = useMemo(() => {
    const map = {}
    for (const p of products) map[p.id] = p
    return map
  }, [products])

  const available = products.filter(
    (p) => (p.quantity || 0) > 0 && !items.some((i) => i.productId === p.id)
  )

  const { subtotal, total, balance } = computeTotals(items, discount, received)

  function addProduct(id) {
    if (!id) return
    const p = productsById[id]
    setItems((list) => [...list, { productId: id, quantity: '1', unitPrice: String(p.sellingPrice ?? 0) }])
    setError('')
  }

  function updateItem(index, key, value) {
    setItems((list) => list.map((it, i) => (i === index ? { ...it, [key]: value } : it)))
  }

  function removeItem(index) {
    setItems((list) => list.filter((_, i) => i !== index))
  }

  function handleSubmit(e) {
    e.preventDefault()
    const result = validateSale(
      { customerId, items, discount, received, paymentMethod, dueDate, note },
      productsById
    )
    if (result.error) {
      setError(result.error)
      return
    }
    setError('')
    onSubmit(result.data)
  }

  const shownError = error || serverError

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 md:items-center md:p-4">
      <div className="flex max-h-[96vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white md:rounded-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-lg font-bold">New sale</h2>
          <button onClick={onClose} disabled={busy} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-canvas">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-4">
          {/* Customer */}
          <div>
            <label htmlFor="s-cust" className="mb-1 block text-sm font-medium">Customer</label>
            <select id="s-cust" className={inputCls} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone}
                </option>
              ))}
            </select>
          </div>

          {/* Products */}
          <div>
            <label htmlFor="s-add" className="mb-1 block text-sm font-medium">Add a product</label>
            <select id="s-add" className={inputCls} value="" onChange={(e) => addProduct(e.target.value)}>
              <option value="">
                {available.length === 0 ? 'No more products in stock' : 'Choose a product...'}
              </option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}{p.brand ? ` (${p.brand})` : ''} — {p.quantity} in stock
                </option>
              ))}
            </select>
          </div>

          {items.length > 0 && (
            <div className="space-y-3">
              {items.map((it, idx) => {
                const p = productsById[it.productId]
                const lineTotal = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)
                return (
                  <div key={it.productId} className="rounded-lg border border-line p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{p?.name}</p>
                        <p className="text-xs text-ink-faint">In stock: {p?.quantity ?? 0}</p>
                      </div>
                      <button type="button" onClick={() => removeItem(idx)} aria-label={`Remove ${p?.name}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-bad hover:bg-bad-light">
                        <Trash2 size={18} />
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-ink-soft">Quantity</label>
                        <input type="number" inputMode="numeric" min="1" step="1" className={inputCls}
                          value={it.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-ink-soft">Price each (Rs.)</label>
                        <input type="number" inputMode="decimal" min="0" className={inputCls}
                          value={it.unitPrice} onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)} />
                      </div>
                    </div>
                    <p className="mt-2 text-right text-sm">Line total: <b>{formatPKR(lineTotal)}</b></p>
                  </div>
                )
              })}
            </div>
          )}

          {/* Discount */}
          <div>
            <label htmlFor="s-disc" className="mb-1 block text-sm font-medium">Discount (Rs., optional)</label>
            <input id="s-disc" type="number" inputMode="decimal" min="0" className={inputCls}
              value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </div>

          {/* Totals */}
          <div className="rounded-lg bg-canvas p-3 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatPKR(subtotal)}</span></div>
            <div className="mt-1 flex justify-between text-base font-bold"><span>Total</span><span>{formatPKR(total)}</span></div>
          </div>

          {/* Payment */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="s-rec" className="block text-sm font-medium">Amount received (Rs.)</label>
              <button type="button" onClick={() => setReceived(String(total > 0 ? total : ''))}
                className="min-h-[36px] px-2 text-sm font-semibold text-ink underline">
                Paid in full
              </button>
            </div>
            <input id="s-rec" type="number" inputMode="decimal" min="0" className={inputCls}
              value={received} onChange={(e) => setReceived(e.target.value)} />
          </div>

          <div className={`rounded-lg p-3 text-sm font-semibold ${balance > 0 ? 'bg-bad-light text-bad' : balance < 0 ? 'bg-warn-light text-warn' : 'bg-ok-light text-ok'}`}>
            {balance > 0 && `Remaining balance (credit): ${formatPKR(balance)}`}
            {balance === 0 && 'Fully paid'}
            {balance < 0 && 'Amount received is more than the total'}
          </div>

          <div>
            <label htmlFor="s-method" className="mb-1 block text-sm font-medium">Payment method</label>
            <select id="s-method" className={inputCls} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>

          {balance > 0 && (
            <div>
              <label htmlFor="s-due" className="mb-1 block text-sm font-medium">Due date for the balance (optional)</label>
              <input id="s-due" type="date" min={todayKey()} className={inputCls}
                value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          )}

          <div>
            <label htmlFor="s-note" className="mb-1 block text-sm font-medium">Note (optional)</label>
            <input id="s-note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          {shownError && (
            <p role="alert" className="rounded-lg bg-bad-light p-3 text-sm text-bad">{shownError}</p>
          )}

          <div className="flex gap-3 pb-2">
            <button type="button" onClick={onClose} disabled={busy} className="btn-ghost flex-1">Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">
              {busy && <Loader2 size={20} className="animate-spin" />}
              {busy ? 'Saving...' : 'Save sale'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}