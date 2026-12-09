import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2, Receipt, Loader2, X } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import {
  EXPENSE_CATEGORIES,
  validateExpense,
  createExpense,
  deleteExpense,
  subscribeExpenses,
} from '../lib/expenses.js'
import { formatPKR, formatDate, todayKey } from '../lib/format.js'

const inputCls = 'min-h-[48px] w-full rounded-lg border border-line bg-white px-3 text-base'

// First day of the current month, e.g. "2026-12-01" (todayKey is Karachi time).
const monthStartKey = () => todayKey().slice(0, 8) + '01'

function ExpenseForm({ onSave, onClose }) {
  const [form, setForm] = useState({
    category: EXPENSE_CATEGORIES[0],
    amount: '',
    date: todayKey(),
    description: '',
  })
  const [error, setError] = useState('')
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  function handleSubmit(e) {
    e.preventDefault()
    const result = validateExpense(form)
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
          <h2 className="text-lg font-bold">Add expense</h2>
          <button onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-canvas">
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 overflow-y-auto p-4">
          <div>
            <label htmlFor="e-cat" className="mb-1 block text-sm font-medium">Category *</label>
            <select id="e-cat" className={inputCls} value={form.category} onChange={set('category')}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="e-amt" className="mb-1 block text-sm font-medium">Amount (Rs.) *</label>
              <input id="e-amt" type="number" inputMode="decimal" min="0" className={inputCls}
                value={form.amount} onChange={set('amount')} autoFocus />
            </div>
            <div>
              <label htmlFor="e-date" className="mb-1 block text-sm font-medium">Date *</label>
              <input id="e-date" type="date" max={todayKey()} className={inputCls}
                value={form.date} onChange={set('date')} />
            </div>
          </div>

          <div>
            <label htmlFor="e-desc" className="mb-1 block text-sm font-medium">Description (optional)</label>
            <input id="e-desc" className={inputCls} placeholder="e.g. November electricity bill"
              value={form.description} onChange={set('description')} />
          </div>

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

export default function Expenses() {
  const { shopId, user } = useAuth()
  const [from, setFrom] = useState(monthStartKey())
  const [to, setTo] = useState(todayKey())
  const [expenses, setExpenses] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [formOpen, setFormOpen] = useState(false)

  const rangeOk = from && to && from <= to

  useEffect(() => {
    if (!rangeOk) return undefined
    setLoading(true)
    const unsubscribe = subscribeExpenses(
      shopId,
      from,
      to,
      (list) => {
        setExpenses(list)
        setLoading(false)
        setLoadError('')
      },
      (err) => {
        console.error(err)
        setLoading(false)
        setLoadError('Could not load expenses. Check your internet connection.')
      }
    )
    return unsubscribe
  }, [shopId, from, to, rangeOk])

  const total = useMemo(() => expenses.reduce((t, e) => t + (e.amount || 0), 0), [expenses])

  const byCategory = useMemo(() => {
    const map = {}
    for (const e of expenses) map[e.category] = (map[e.category] || 0) + (e.amount || 0)
    return Object.entries(map).sort((a, b) => b[1] - a[1])
  }, [expenses])

  function reportError(err) {
    console.error(err)
    setNotice(
      err?.code === 'permission-denied'
        ? 'Not allowed. Your shop may be paused.'
        : 'Could not save the change. Please try again.'
    )
  }

  function handleSave(data) {
    setFormOpen(false)
    setNotice('')
    createExpense(shopId, data, user.uid).catch(reportError)
  }

  function handleDelete(e) {
    if (!window.confirm(`Delete this expense of ${formatPKR(e.amount)} (${e.category})? This cannot be undone.`)) return
    setNotice('')
    deleteExpense(shopId, e.id).catch(reportError)
  }

  return (
    <>
      <PageHeader
        title="Expenses"
        subtitle="Rent, bills, wages and other shop costs"
        action={
          <button className="btn-sun" onClick={() => setFormOpen(true)}>
            <Plus size={20} /> Add expense
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="x-from" className="mb-1 block text-sm font-medium">From</label>
          <input id="x-from" type="date" className={inputCls} value={from} max={to || todayKey()}
            onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="x-to" className="mb-1 block text-sm font-medium">To</label>
          <input id="x-to" type="date" className={inputCls} value={to} min={from} max={todayKey()}
            onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {!rangeOk && (
        <p role="alert" className="mt-3 rounded-lg bg-warn-light p-3 text-sm text-warn">
          Choose a start date that is on or before the end date.
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <StatCard label="Total expenses" value={formatPKR(total)} tone={total > 0 ? 'bad' : 'default'} />
        <StatCard label="Number of expenses" value={expenses.length} />
      </div>

      {notice && <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{notice}</p>}
      {loadError && <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{loadError}</p>}

      {byCategory.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-lg font-semibold">By category</h2>
          <div className="card divide-y divide-line !p-0">
            {byCategory.map(([name, sum]) => (
              <div key={name} className="flex justify-between p-3 text-sm">
                <span>{name}</span>
                <span className="font-semibold">{formatPKR(sum)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-5">
        <h2 className="mb-2 text-lg font-semibold">All expenses</h2>
        {!rangeOk ? null : loading ? (
          <div className="flex justify-center py-10"><Loader2 size={28} className="animate-spin text-ink-soft" /></div>
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No expenses in this period"
            text="Add an expense, or change the dates above."
            action={<button className="btn-sun" onClick={() => setFormOpen(true)}><Plus size={20} /> Add expense</button>}
          />
        ) : (
          <div className="space-y-3">
            {expenses.map((e) => (
              <div key={e.id} className="card flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{e.category}</p>
                  <p className="text-sm text-ink-soft">{formatDate(e.dateKey)}</p>
                  {e.description && <p className="truncate text-sm text-ink-faint">{e.description}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <p className="text-base font-bold">{formatPKR(e.amount)}</p>
                  <button
                    className="flex h-11 w-11 items-center justify-center rounded-lg text-bad hover:bg-bad-light"
                    aria-label={`Delete expense ${e.category}`}
                    onClick={() => handleDelete(e)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {formOpen && <ExpenseForm onSave={handleSave} onClose={() => setFormOpen(false)} />}
    </>
  )
}