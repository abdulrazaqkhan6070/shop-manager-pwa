
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  collection, query, where, orderBy, limit, onSnapshot,
} from 'firebase/firestore'
import {
  Plus, PackagePlus, UserPlus, BarChart3, Receipt,
  AlertTriangle, Clock, PackageX, CheckCircle2, Loader2,
} from 'lucide-react'

import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { db } from '../lib/firebase.js'
import { subscribeProducts } from '../lib/products.js'
import { subscribeOpenCredit, dueInfo } from '../lib/credit.js'
import { summarize } from '../lib/reports.js'
import {
  formatPKR, formatDate, formatDateTime, todayKey,
} from '../lib/format.js'

// Dashboard quick actions
const QUICK = [
  { to: '/sales', label: 'New Sale', icon: Plus, cls: 'btn-sun' },
  { to: '/products', label: 'Add Product', icon: PackagePlus, cls: 'btn-ghost' },
  { to: '/customers', label: 'Add Customer', icon: UserPlus, cls: 'btn-ghost' },
  { to: '/reports', label: 'View Reports', icon: BarChart3, cls: 'btn-ghost' },
]

const mapDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }))
const millis = (ts) => (ts?.toMillis ? ts.toMillis() : Date.now())

// Alert card
function AlertCard({ to, icon: Icon, tone, title, text }) {
  const toneCls = {
    bad: 'border-red-200 bg-red-50 text-bad',
    warn: 'border-amber-200 bg-amber-50 text-warn',
  }[tone]

  return (
    <Link
      to={to}
      className={`group flex items-start gap-3 rounded-2xl border p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${toneCls}`}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/80">
        <Icon size={21} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        <p className="mt-1 text-sm opacity-80">{text}</p>
      </div>
    </Link>
  )
}

// Monthly sales chart
function MonthChart({ days }) {
  const max = Math.max(1, ...days.flatMap((d) => [d.sales, d.cash]))

  return (
    <div>
      <div className="flex items-center gap-4 text-xs text-ink-soft">
        <span className="flex items-center gap-1.5">
          <i className="inline-block h-3 w-3 rounded-sm bg-ink" />
          Sales
        </span>

        <span className="flex items-center gap-1.5">
          <i className="inline-block h-3 w-3 rounded-sm bg-ok" />
          Cash received
        </span>
      </div>

      <div className="mt-3 overflow-x-auto">
        <div
          className="flex h-40 items-end gap-1"
          style={{ minWidth: days.length * 22 }}
        >
          {days.map((d) => (
            <div
              key={d.dateKey}
              className="flex h-full w-5 shrink-0 flex-col justify-end"
              title={`${formatDate(d.dateKey)}: sales ${formatPKR(d.sales)}, cash ${formatPKR(d.cash)}`}
            >
              <div className="flex flex-1 items-end gap-px">
                <div
                  className="w-1/2 rounded-t-sm bg-ink"
                  style={{
                    height: `${(d.sales / max) * 100}%`,
                    minHeight: d.sales > 0 ? 2 : 0,
                  }}
                />

                <div
                  className="w-1/2 rounded-t-sm bg-ok"
                  style={{
                    height: `${(d.cash / max) * 100}%`,
                    minHeight: d.cash > 0 ? 2 : 0,
                  }}
                />
              </div>

              <span className="mt-1 text-center text-[10px] text-ink-faint">
                {Number(d.dateKey.slice(8))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { shopId } = useAuth()

  const today = todayKey()
  const monthStart = today.slice(0, 8) + '01'

  const [products, setProducts] = useState([])
  const [openCredit, setOpenCredit] = useState([])
  const [monthSales, setMonthSales] = useState([])
  const [monthPayments, setMonthPayments] = useState([])
  const [recentSales, setRecentSales] = useState([])
  const [recentPayments, setRecentPayments] = useState([])
  const [ready, setReady] = useState({})
  const [loadError, setLoadError] = useState('')

  // Firebase subscriptions
  useEffect(() => {
    const onErr = (err) => {
      console.error(err)
      setLoadError(
        'Some figures could not be loaded. Check your internet connection.'
      )
    }

    const mark = (key) => setReady((r) => ({ ...r, [key]: true }))
    const col = (name) => collection(db, 'shops', shopId, name)

    const unsubs = [
      subscribeProducts(
        shopId,
        (l) => {
          setProducts(l)
          mark('products')
        },
        onErr
      ),

      subscribeOpenCredit(
        shopId,
        (l) => {
          setOpenCredit(l)
          mark('credit')
        },
        onErr
      ),

      onSnapshot(
        query(col('sales'), where('dateKey', '>=', monthStart)),
        (s) => {
          setMonthSales(mapDocs(s))
          mark('monthSales')
        },
        onErr
      ),

      onSnapshot(
        query(col('payments'), where('dateKey', '>=', monthStart)),
        (s) => {
          setMonthPayments(mapDocs(s))
          mark('monthPayments')
        },
        onErr
      ),

      onSnapshot(
        query(col('sales'), orderBy('createdAt', 'desc'), limit(6)),
        (s) => {
          setRecentSales(mapDocs(s))
          mark('recentSales')
        },
        onErr
      ),

      onSnapshot(
        query(col('payments'), orderBy('createdAt', 'desc'), limit(6)),
        (s) => {
          setRecentPayments(mapDocs(s))
          mark('recentPayments')
        },
        onErr
      ),
    ]

    return () => unsubs.forEach((u) => u())
  }, [shopId, monthStart])

  const loading = ![
    'products',
    'credit',
    'monthSales',
    'monthPayments',
    'recentSales',
    'recentPayments',
  ].every((k) => ready[k])

  // Today's figures
  const todayFigures = useMemo(
    () =>
      summarize({
        sales: monthSales.filter((s) => s.dateKey === today),
        payments: monthPayments.filter((p) => p.dateKey === today),
        purchases: [],
        expenses: [],
      }),
    [monthSales, monthPayments, today]
  )

  // Monthly figures
  const monthFigures = useMemo(
    () =>
      summarize({
        sales: monthSales,
        payments: monthPayments,
        purchases: [],
        expenses: [],
      }),
    [monthSales, monthPayments]
  )

  // Chart data
  const chartDays = useMemo(() => {
    const byDay = {}

    for (const d of monthFigures.daily) {
      byDay[d.dateKey] = d
    }

    const last = Number(today.slice(8))

    return Array.from({ length: last }, (_, i) => {
      const key =
        monthStart.slice(0, 8) + String(i + 1).padStart(2, '0')

      return byDay[key] || {
        dateKey: key,
        sales: 0,
        cash: 0,
        count: 0,
      }
    })
  }, [monthFigures, monthStart, today])

  // Stock calculations
  const stockInfo = useMemo(() => {
    const inStock = products.filter((p) => (p.quantity || 0) > 0)

    const units = inStock.reduce(
      (t, p) => t + (p.quantity || 0),
      0
    )

    const low = products
      .filter(
        (p) =>
          (p.quantity || 0) <= (p.lowStockThreshold || 0)
      )
      .sort(
        (a, b) =>
          (a.quantity || 0) - (b.quantity || 0)
      )

    const out = products.filter(
      (p) => (p.quantity || 0) <= 0
    ).length

    return {
      inStockCount: inStock.length,
      units,
      low,
      out,
    }
  }, [products])

  // Customer credit calculations
  const credit = useMemo(() => {
    let total = 0
    let overdue = 0
    let overdueCount = 0
    let soon = 0
    let soonCount = 0

    for (const s of openCredit) {
      const bal = s.balance || 0
      total += bal

      const info = dueInfo(s)

      if (info.status === 'overdue') {
        overdue += bal
        overdueCount += 1
      } else if (info.status === 'upcoming') {
        soon += bal
        soonCount += 1
      }
    }

    return {
      total,
      overdue,
      overdueCount,
      soon,
      soonCount,
    }
  }, [openCredit])

  // Recent transactions
  const recent = useMemo(() => {
    const items = []

    for (const s of recentSales) {
      items.push({
        key: 's' + s.id,
        time: millis(s.createdAt),
        kind: 'sale',
        title: `${s.invoiceNo} · ${s.customerName}`,
        sub: s.balance > 0
          ? `Owes ${formatPKR(s.balance)}`
          : 'Paid',
        amount: s.total,
      })
    }

    for (const p of recentPayments) {
      if (p.type !== 'payment') continue

      items.push({
        key: 'p' + p.id,
        time: millis(p.createdAt),
        kind: 'payment',
        title: `Payment · ${p.customerName}`,
        sub: `${p.method} · for ${p.invoiceNo}`,
        amount: p.amount,
      })
    }

    return items.sort((a, b) => b.time - a.time).slice(0, 8)
  }, [recentSales, recentPayments])

  const hasAlerts =
    credit.overdueCount > 0 ||
    credit.soonCount > 0 ||
    stockInfo.low.length > 0

  return (
    <>
      <PageHeader
        title="Today"
        subtitle={formatDate(new Date())}
      />

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {QUICK.map(({ to, label, icon: Icon, cls }) => (
          <Link
            key={label}
            to={to}
            className={`${cls} group flex min-h-[90px] flex-col gap-2 rounded-2xl py-4 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-md`}
          >
            <Icon
              size={25}
              strokeWidth={2.2}
              className="transition-transform duration-200 group-hover:scale-110"
            />
            <span className="text-sm font-semibold">{label}</span>
          </Link>
        ))}
      </div>

      {/* Loading Error */}
      {loadError && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad"
        >
          {loadError}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2
            size={28}
            className="animate-spin text-ink-soft"
          />
        </div>
      ) : (
        <>
          {/* Statistics */}
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Today's sales"
              value={formatPKR(todayFigures.revenue)}
              hint={`${todayFigures.salesCount} sale${todayFigures.salesCount === 1 ? '' : 's'}`}
            />

            <StatCard
              label="Cash received today"
              value={formatPKR(todayFigures.cashReceived)}
              tone="ok"
            />

            <StatCard
              label="Customers owe you"
              value={formatPKR(credit.total)}
              tone={credit.total > 0 ? 'bad' : 'default'}
            />

            <StatCard
              label="Products in stock"
              value={stockInfo.inStockCount}
              hint={`${stockInfo.units} items in total`}
            />
          </div>

          {/* Alerts */}
          <section className="mt-6">
            <h2 className="mb-3 text-lg font-bold text-ink">
              Alerts
            </h2>

            {hasAlerts ? (
              <div className="grid gap-3 md:grid-cols-2">
                {credit.overdueCount > 0 && (
                  <AlertCard
                    to="/credit"
                    icon={AlertTriangle}
                    tone="bad"
                    title={`${credit.overdueCount} overdue payment${credit.overdueCount === 1 ? '' : 's'}`}
                    text={`${formatPKR(credit.overdue)} is past its due date. Tap to see who.`}
                  />
                )}

                {credit.soonCount > 0 && (
                  <AlertCard
                    to="/credit"
                    icon={Clock}
                    tone="warn"
                    title={`${credit.soonCount} payment${credit.soonCount === 1 ? '' : 's'} due in 7 days`}
                    text={`${formatPKR(credit.soon)} is coming due soon.`}
                  />
                )}

                {stockInfo.low.length > 0 && (
                  <AlertCard
                    to="/products"
                    icon={PackageX}
                    tone="warn"
                    title={`${stockInfo.low.length} product${stockInfo.low.length === 1 ? '' : 's'} low on stock`}
                    text={
                      stockInfo.out > 0
                        ? `${stockInfo.out} out of stock. Tap to restock.`
                        : 'Tap to restock.'
                    }
                  />
                )}
              </div>
            ) : (
              <p className="card flex items-center gap-2 text-ok">
                <CheckCircle2 size={20} />
                All clear: nothing overdue and no low stock.
              </p>
            )}
          </section>

          {/* Low Stock and Recent Transactions */}
          <div className="mt-6 grid gap-5 lg:grid-cols-2">

            {/* Low Stock */}
            <section className="min-w-0">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-warn">
                    <PackageX size={21} />
                  </span>

                  <div>
                    <h2 className="font-bold text-ink">
                      Low stock
                    </h2>
                    <p className="text-xs text-ink-faint">
                      Inventory needing attention
                    </p>
                  </div>
                </div>

                {stockInfo.low.length > 0 && (
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-warn">
                    {stockInfo.low.length} items
                  </span>
                )}
              </div>

              {stockInfo.low.length === 0 ? (
                <EmptyState
                  title="Nothing running low"
                  text="Products at or below their alert level will appear here."
                />
              ) : (
                <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
                  {stockInfo.low.slice(0, 6).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 border-b border-line p-4 text-sm transition-colors last:border-b-0 hover:bg-canvas"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-canvas text-ink-soft">
                          <PackageX size={18} />
                        </span>

                        <span className="truncate font-semibold text-ink">
                          {p.name}
                        </span>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                          (p.quantity || 0) <= 0
                            ? 'bg-bad-light text-bad'
                            : 'bg-warn-light text-warn'
                        }`}
                      >
                        {(p.quantity || 0) <= 0
                          ? 'Out of stock'
                          : `${p.quantity} left`}
                      </span>
                    </div>
                  ))}

                  {stockInfo.low.length > 6 && (
                    <Link
                      to="/products"
                      className="block border-t border-line bg-canvas/60 p-3 text-center text-sm font-bold text-ink-soft transition hover:bg-canvas"
                    >
                      See all {stockInfo.low.length} products
                    </Link>
                  )}
                </div>
              )}
            </section>

            {/* Recent Transactions */}
            <section className="min-w-0">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sun-light text-ink">
                  <Receipt size={21} />
                </span>

                <div>
                  <h2 className="font-bold text-ink">
                    Recent transactions
                  </h2>
                  <p className="text-xs text-ink-faint">
                    Your latest sales and payments
                  </p>
                </div>
              </div>

              {recent.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="No sales yet"
                  text="Your latest sales and payments will show here."
                />
              ) : (
                <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
                  {recent.map((r) => (
                    <div
                      key={r.key}
                      className="flex items-center justify-between gap-3 border-b border-line p-4 transition-colors last:border-b-0 hover:bg-canvas"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                            r.kind === 'payment'
                              ? 'bg-ok-light text-ok'
                              : 'bg-canvas text-ink-soft'
                          }`}
                        >
                          {r.kind === 'payment' ? (
                            <CheckCircle2 size={18} />
                          ) : (
                            <Receipt size={18} />
                          )}
                        </span>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-ink">
                            {r.title}
                          </p>

                          <p className="mt-1 truncate text-xs text-ink-faint">
                            {formatDateTime(new Date(r.time))} · {r.sub}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 text-sm font-extrabold ${
                          r.kind === 'payment'
                            ? 'text-ok'
                            : 'text-ink'
                        }`}
                      >
                        {r.kind === 'payment' ? '+ ' : ''}
                        {formatPKR(r.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Monthly Summary */}
          <section className="mt-6">
            <h2 className="mb-3 text-lg font-bold text-ink">
              This month
            </h2>

            <div className="grid grid-cols-3 gap-3">
              <StatCard
                label="Sales revenue"
                value={formatPKR(monthFigures.revenue)}
              />

              <StatCard
                label="Cash received"
                value={formatPKR(monthFigures.cashReceived)}
                tone="ok"
              />

              <StatCard
                label="Credit given"
                value={formatPKR(monthFigures.creditGiven)}
                tone={
                  monthFigures.creditGiven > 0
                    ? 'warn'
                    : 'default'
                }
              />
            </div>

            <div className="card mt-3">
              {monthFigures.salesCount === 0 &&
              monthFigures.cashReceived === 0 ? (
                <p className="text-ink-soft">
                  No sales yet this month. The daily chart will appear
                  after your first sale.
                </p>
              ) : (
                <MonthChart days={chartDays} />
              )}
            </div>

            <p className="mt-2 text-xs text-ink-faint">
              Sales revenue is what you sold. Cash received is the money
              that actually came in, including later payments on credit.
            </p>
          </section>
        </>
      )}
    </>
  )
}
