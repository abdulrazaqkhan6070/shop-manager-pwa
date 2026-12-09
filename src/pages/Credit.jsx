import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Wallet, Loader2, ChevronRight } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { DueBadge } from './CustomerLedger.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { subscribeOpenCredit, dueInfo } from '../lib/credit.js'
import { formatPKR, formatDate } from '../lib/format.js'

function SaleRow({ sale }) {
  return (
    <Link
      to={`/customers/${sale.customerId}`}
      className="card flex items-center justify-between gap-3 hover:bg-canvas"
    >
      <div className="min-w-0">
        <p className="truncate font-semibold">{sale.customerName}</p>
        <p className="text-sm text-ink-soft">
          {sale.invoiceNo}
          {sale.dueDate ? ` · due ${formatDate(sale.dueDate)}` : ''}
        </p>
        <div className="mt-1"><DueBadge sale={sale} /></div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <p className="text-base font-bold text-bad">{formatPKR(sale.balance)}</p>
        <ChevronRight size={20} className="text-ink-faint" />
      </div>
    </Link>
  )
}

function Group({ title, tone, sales }) {
  if (sales.length === 0) return null
  const sum = sales.reduce((t, s) => t + (s.balance || 0), 0)
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className={`text-lg font-semibold ${tone}`}>{title} ({sales.length})</h2>
        <p className="text-sm font-semibold">{formatPKR(sum)}</p>
      </div>
      <div className="space-y-3">
        {sales.map((s) => <SaleRow key={s.id} sale={s} />)}
      </div>
    </section>
  )
}

export default function Credit() {
  const { shopId } = useAuth()
  const [sales, setSales] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    const unsubscribe = subscribeOpenCredit(
      shopId,
      (list) => {
        setSales(list)
        setLoading(false)
        setLoadError('')
      },
      (err) => {
        console.error(err)
        setLoading(false)
        setLoadError('Could not load credit sales. Check your internet connection.')
      }
    )
    return unsubscribe
  }, [shopId])

  const groups = useMemo(() => {
    const overdue = []
    const upcoming = []
    const other = []
    for (const s of sales) {
      const info = dueInfo(s)
      if (info.status === 'overdue') overdue.push({ ...s, _days: info.days })
      else if (info.status === 'upcoming') upcoming.push({ ...s, _days: info.days })
      else other.push(s)
    }
    overdue.sort((a, b) => b._days - a._days) // most late first
    upcoming.sort((a, b) => a._days - b._days) // soonest first
    other.sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))
    const sum = (list) => list.reduce((t, s) => t + (s.balance || 0), 0)
    return {
      overdue, upcoming, other,
      totalOwed: sum(sales),
      overdueAmount: sum(overdue),
      upcomingAmount: sum(upcoming),
    }
  }, [sales])

  return (
    <>
      <PageHeader title="Credit" subtitle="Who owes money, and when it is due" />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Total owed" value={formatPKR(groups.totalOwed)} tone={groups.totalOwed > 0 ? 'bad' : 'default'} />
        <StatCard label="Overdue" value={formatPKR(groups.overdueAmount)} tone={groups.overdueAmount > 0 ? 'bad' : 'default'} />
        <StatCard label="Due in 7 days" value={formatPKR(groups.upcomingAmount)} tone={groups.upcomingAmount > 0 ? 'warn' : 'default'} />
      </div>

      {loadError && <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{loadError}</p>}

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 size={28} className="animate-spin text-ink-soft" /></div>
      ) : sales.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={Wallet}
            title="No unpaid sales"
            text="When a customer buys on credit, the unpaid amount will appear here."
          />
        </div>
      ) : (
        <>
          <Group title="Overdue" tone="text-bad" sales={groups.overdue} />
          <Group title="Due in the next 7 days" tone="text-warn" sales={groups.upcoming} />
          <Group title="Other unpaid sales" tone="text-ink" sales={groups.other} />
          <p className="mt-4 text-xs text-ink-faint">Tap a sale to open the customer's ledger and record a payment.</p>
        </>
      )}
    </>
  )
}