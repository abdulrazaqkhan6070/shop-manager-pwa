import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Printer, Loader2, Banknote } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { fetchReportData, summarize } from '../lib/reports.js'
import { subscribeProducts } from '../lib/products.js'
import { subscribeOpenCredit } from '../lib/credit.js'
import { formatPKR, formatDate, todayKey } from '../lib/format.js'

const inputCls = 'min-h-[48px] w-full rounded-lg border border-line bg-white px-3 text-base'

// ---- date helpers (all keys look like "2026-12-01") ----
const parse = (k) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const toKey = (dt) => dt.toISOString().slice(0, 10)
const addDays = (k, n) => {
  const dt = parse(k)
  dt.setUTCDate(dt.getUTCDate() + n)
  return toKey(dt)
}
const monthStart = () => todayKey().slice(0, 8) + '01'
const lastMonth = () => {
  const t = parse(todayKey())
  const start = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1))
  const end = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0))
  return [toKey(start), toKey(end)]
}

const PRESETS = [
  { label: 'Today', range: () => [todayKey(), todayKey()] },
  { label: 'Last 7 days', range: () => [addDays(todayKey(), -6), todayKey()] },
  { label: 'This month', range: () => [monthStart(), todayKey()] },
  { label: 'Last month', range: () => lastMonth() },
]

function Section({ title, children, note }) {
  return (
    <section className="mt-6 break-inside-avoid">
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      {children}
      {note && <p className="mt-2 text-xs text-ink-faint">{note}</p>}
    </section>
  )
}

function Row({ label, value, bold, tone }) {
  const toneCls = tone === 'bad' ? 'text-bad' : tone === 'ok' ? 'text-ok' : ''
  return (
    <div className={`flex justify-between gap-3 p-3 text-sm ${bold ? 'font-bold' : ''}`}>
      <span>{label}</span>
      <span className={`font-semibold ${toneCls}`}>{value}</span>
    </div>
  )
}

export default function Reports() {
  const { shopId, shop } = useAuth()
  const [from, setFrom] = useState(monthStart())
  const [to, setTo] = useState(todayKey())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [products, setProducts] = useState([])
  const [openCredit, setOpenCredit] = useState([])

  const rangeOk = from && to && from <= to

  // Report for the chosen dates
  useEffect(() => {
    if (!rangeOk) return undefined
    let cancelled = false
    setLoading(true)
    setError('')
    fetchReportData(shopId, from, to)
      .then((raw) => {
        if (!cancelled) setData(summarize(raw))
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setError('Could not load the report. Check your internet connection and try again.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [shopId, from, to, rangeOk])

  // Live: current stock and current unpaid balances (not limited by the dates)
  useEffect(() => {
    const noop = (err) => console.error(err)
    const u1 = subscribeProducts(shopId, setProducts, noop)
    const u2 = subscribeOpenCredit(shopId, setOpenCredit, noop)
    return () => { u1(); u2() }
  }, [shopId])

  const outstanding = useMemo(() => {
    const total = openCredit.reduce((t, s) => t + (s.balance || 0), 0)
    const byCustomer = {}
    for (const s of openCredit) {
      const row = byCustomer[s.customerId] || { name: s.customerName, owed: 0 }
      row.owed += s.balance || 0
      byCustomer[s.customerId] = row
    }
    const list = Object.values(byCustomer).sort((a, b) => b.owed - a.owed)
    return { total, list }
  }, [openCredit])

  const stock = useMemo(() => {
    let value = 0
    let low = 0
    for (const p of products) {
      value += (p.quantity || 0) * (p.purchasePrice || 0)
      if ((p.quantity || 0) <= (p.lowStockThreshold || 0)) low += 1
    }
    return { value, low }
  }, [products])

  return (
    <>
      <style>{`
        @media print {
          aside, header, nav, .no-print { display: none !important; }
          html, body, #root, #root > div { height: auto !important; overflow: visible !important; }
          main { overflow: visible !important; padding: 0 !important; }
          body { background: white !important; }
          @page { margin: 10mm; }
        }
      `}</style>

      <PageHeader
        title="Reports"
        subtitle={shop?.name}
        action={
          <div className="no-print flex gap-2">
            <Link to="/expenses" className="btn-ghost"><Banknote size={18} /> Expenses</Link>
            <button className="btn-sun" onClick={() => window.print()}><Printer size={18} /> Print</button>
          </div>
        }
      />

      <div className="no-print">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.label} className="btn-ghost min-h-[44px] !px-3 text-sm"
              onClick={() => { const [a, b] = p.range(); setFrom(a); setTo(b) }}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="r-from" className="mb-1 block text-sm font-medium">From</label>
            <input id="r-from" type="date" className={inputCls} value={from} max={to || todayKey()}
              onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label htmlFor="r-to" className="mb-1 block text-sm font-medium">To</label>
            <input id="r-to" type="date" className={inputCls} value={to} min={from} max={todayKey()}
              onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
      </div>

      <p className="mt-3 text-sm font-medium text-ink-soft">
        Report period: {rangeOk ? `${formatDate(from)} to ${formatDate(to)}` : '—'}
      </p>

      {!rangeOk && (
        <p role="alert" className="mt-3 rounded-lg bg-warn-light p-3 text-sm text-warn">
          Choose a start date that is on or before the end date.
        </p>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-bad-light p-3 text-sm text-bad">{error}</p>}

      {rangeOk && loading && (
        <div className="flex justify-center py-12"><Loader2 size={28} className="animate-spin text-ink-soft" /></div>
      )}

      {rangeOk && !loading && data && (
        <>
          <Section
            title="Sales and cash"
            note="Sales revenue is the value of everything sold in this period, paid or not. Cash received is the money that actually came in, including payments on older credit sales."
          >
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Sales revenue" value={formatPKR(data.revenue)} hint={`${data.salesCount} sale${data.salesCount === 1 ? '' : 's'}`} />
              <StatCard label="Cash received" value={formatPKR(data.cashReceived)} tone="ok" />
              <StatCard label="Credit given (unpaid at sale)" value={formatPKR(data.creditGiven)} tone={data.creditGiven > 0 ? 'warn' : 'default'} />
              <StatCard label="Discounts given" value={formatPKR(data.discounts)} />
            </div>
            <div className="card mt-3 divide-y divide-line !p-0">
              <Row label="Cash received with the sale" value={formatPKR(data.cashAtSale)} />
              <Row label="Later payments on credit sales" value={formatPKR(data.laterPayments)} />
              <Row label="Total cash received" value={formatPKR(data.cashReceived)} bold />
              {data.byMethod.map(([method, amount]) => (
                <Row key={method} label={`   of which ${method}`} value={formatPKR(amount)} />
              ))}
            </div>
          </Section>

          <Section
            title="Profit and costs"
            note="Cost of goods sold uses the purchase price saved on each sale. Stock bought is shown for information only and is not subtracted again, because its cost is already counted when the goods are sold."
          >
            <div className="card divide-y divide-line !p-0">
              <Row label="Sales revenue" value={formatPKR(data.revenue)} />
              <Row label="Cost of goods sold" value={`- ${formatPKR(data.costOfGoods)}`} />
              <Row label="Gross profit" value={formatPKR(data.grossProfit)} bold />
              <Row label="Expenses" value={`- ${formatPKR(data.expensesTotal)}`} />
              <Row
                label="Profit after expenses"
                value={formatPKR(data.grossProfit - data.expensesTotal)}
                bold
                tone={data.grossProfit - data.expensesTotal >= 0 ? 'ok' : 'bad'}
              />
              <Row label="Stock purchased in this period (information)" value={formatPKR(data.purchasesTotal)} />
            </div>
          </Section>

          <Section title="Day by day">
            {data.daily.length === 0 ? (
              <p className="card text-ink-soft">No sales or payments in this period.</p>
            ) : (
              <div className="card overflow-x-auto !p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-ink-faint">
                      <th className="p-3 font-medium">Date</th>
                      <th className="p-3 text-right font-medium">Sales</th>
                      <th className="p-3 text-right font-medium">Sales amount</th>
                      <th className="p-3 text-right font-medium">Cash received</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.daily.map((d) => (
                      <tr key={d.dateKey} className="border-b border-line">
                        <td className="p-3">{formatDate(d.dateKey)}</td>
                        <td className="p-3 text-right">{d.count}</td>
                        <td className="p-3 text-right">{formatPKR(d.sales)}</td>
                        <td className="p-3 text-right">{formatPKR(d.cash)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Best-selling products">
            {data.bestSellers.length === 0 ? (
              <p className="card text-ink-soft">No products sold in this period.</p>
            ) : (
              <div className="card divide-y divide-line !p-0">
                {data.bestSellers.map((p, idx) => (
                  <div key={p.name + idx} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span className="min-w-0 truncate">{idx + 1}. {p.name}</span>
                    <span className="shrink-0 text-right">
                      <b>{p.quantity}</b> sold · {formatPKR(p.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </>
      )}

      <Section title="Customers who owe money" note="This is the position right now, not limited to the dates above.">
        <div className="card divide-y divide-line !p-0">
          <Row label="Total outstanding" value={formatPKR(outstanding.total)} bold tone={outstanding.total > 0 ? 'bad' : undefined} />
          {outstanding.list.map((c) => (
            <Row key={c.name + c.owed} label={c.name} value={formatPKR(c.owed)} />
          ))}
        </div>
      </Section>

      <Section title="Stock report" note="This is the position right now, not limited to the dates above.">
        <div className="mb-3 grid grid-cols-3 gap-3">
          <StatCard label="Products" value={products.length} />
          <StatCard label="Low or out of stock" value={stock.low} tone={stock.low > 0 ? 'warn' : 'default'} />
          <StatCard label="Stock value (at cost)" value={formatPKR(stock.value)} />
        </div>
        {products.length === 0 ? (
          <p className="card text-ink-soft">No products yet.</p>
        ) : (
          <div className="card overflow-x-auto !p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-faint">
                  <th className="p-3 font-medium">Product</th>
                  <th className="p-3 text-right font-medium">In stock</th>
                  <th className="p-3 text-right font-medium">Value (cost)</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const low = (p.quantity || 0) <= (p.lowStockThreshold || 0)
                  return (
                    <tr key={p.id} className="border-b border-line">
                      <td className="p-3">
                        {p.name}
                        {low && <span className="ml-2 rounded-full bg-warn-light px-2 py-0.5 text-xs font-semibold text-warn">Low</span>}
                      </td>
                      <td className="p-3 text-right">{p.quantity}</td>
                      <td className="p-3 text-right">{formatPKR((p.quantity || 0) * (p.purchasePrice || 0))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  )
}