import { useState } from 'react'
import { X, Loader2 } from 'lucide-react'
import { PAYMENT_METHODS } from '../lib/sales.js'
import { validatePayment } from '../lib/credit.js'
import { formatPKR, formatDate } from '../lib/format.js'

const inputCls = 'min-h-[48px] w-full rounded-lg border border-line bg-white px-3 text-base'

// openSales: this customer's sales that still have a balance.
export default function PaymentForm({ customerName, openSales, initialSaleId, busy, serverError, onSubmit, onClose }) {
  const [saleId, setSaleId] = useState(initialSaleId || openSales[0]?.id || '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('Cash')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const sale = openSales.find((s) => s.id === saleId)

  function handleSubmit(e) {
    e.preventDefault()
    const result = validatePayment({ amount, method, note }, sale)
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
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl bg-white md:rounded-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">Record payment</h2>
            <p className="truncate text-sm text-ink-soft">{customerName}</p>
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-canvas">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 overflow-y-auto p-4">
          <div>
            <label htmlFor="pay-sale" className="mb-1 block text-sm font-medium">Payment is for</label>
            <select id="pay-sale" className={inputCls} value={saleId}
              onChange={(e) => { setSaleId(e.target.value); setAmount('') }}>
              {openSales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.invoiceNo} · owes {formatPKR(s.balance)}{s.dueDate ? ` · due ${formatDate(s.dueDate)}` : ''}
                </option>
              ))}
            </select>
          </div>

          {sale && (
            <div className="rounded-lg bg-canvas p-3 text-sm">
              Still to pay on this sale: <b>{formatPKR(sale.balance)}</b>
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="pay-amt" className="block text-sm font-medium">Amount received (Rs.) *</label>
              {sale && (
                <button type="button" onClick={() => setAmount(String(sale.balance))}
                  className="min-h-[36px] px-2 text-sm font-semibold text-ink underline">
                  Pay full balance
                </button>
              )}
            </div>
            <input id="pay-amt" type="number" inputMode="decimal" min="0" className={inputCls}
              value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </div>

          <div>
            <label htmlFor="pay-method" className="mb-1 block text-sm font-medium">Payment method</label>
            <select id="pay-method" className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>

          <div>
            <label htmlFor="pay-note" className="mb-1 block text-sm font-medium">Note (optional)</label>
            <input id="pay-note" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          {shownError && (
            <p role="alert" className="rounded-lg bg-bad-light p-3 text-sm text-bad">{shownError}</p>
          )}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={busy} className="btn-ghost flex-1">Cancel</button>
            <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-60">
              {busy && <Loader2 size={20} className="animate-spin" />}
              {busy ? 'Saving...' : 'Save payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}