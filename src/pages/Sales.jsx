import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, ReceiptText, Loader2, Printer, CloudOff, AlertTriangle } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import SaleForm from '../components/SaleForm.jsx'
import Receipt from '../components/Receipt.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSync } from '../context/SyncContext.jsx'
import { subscribeProducts } from '../lib/products.js'
import { subscribeCustomers } from '../lib/customers.js'
import {
  subscribeSales,
  createSale,
  newSaleId,
  reserveStock,
  computeTotals,
  SaleError,
} from '../lib/sales.js'
import { queueSale } from '../lib/sync.js'
import { STATUS } from '../lib/outbox.js'
import { formatPKR, formatDateTime, todayKey } from '../lib/format.js'

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

// True when the problem is only "no usable connection right now".
function isConnectionProblem(err) {
  const code = err?.code || ''
  return (
    !navigator.onLine ||
    err?.name === 'TypeError' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded'
  )
}

function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error('timeout'), { code: 'unavailable' })),
      ms
    )
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

function friendlyError(err) {
  if (err instanceof SaleError) return err.message
  const code = err?.code || ''
  if (code === 'permission-denied') return 'Not allowed. Your shop may be paused.'
  if (code === 'aborted' || code === 'failed-precondition') {
    return 'Another phone changed the stock at the same moment. Please press Save sale again.'
  }
  return 'Could not save the sale. Please try again.'
}

// Receipt-ready description of a sale, stored with a waiting sale.
function buildSummary(input, products, customers) {
  const byId = {}
  for (const p of products) byId[p.id] = p
  const items = input.items.map((i) => {
    const p = byId[i.productId]
    return {
      productId: i.productId,
      name: p?.name || 'Item',
      brand: p?.brand || '',
      model: p?.model || '',
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: round2(i.quantity * i.unitPrice),
    }
  })
  const { subtotal, total, balance } = computeTotals(items, input.discount, input.received)
  const customer = input.customerId ? customers.find((c) => c.id === input.customerId) : null
  return {
    invoiceNo: 'Invoice number pending',
    customerName: customer ? customer.name : 'Walk-in Customer',
    customerPhone: customer ? customer.phone : '',
    items,
    subtotal,
    discount: input.discount,
    total,
    amountReceived: input.received,
    balance,
    paymentMethod: input.paymentMethod,
    dueDate: input.dueDate,
    note: input.note,
  }
}

export default function Sales() {
  const { shopId, shop, user } = useAuth()
  const { entries, pendingCount, retry, discard } = useSync()
  const [products, setProducts] = useState([])
  const [customers, setCustomers] = useState([])
  const [sales, setSales] = useState([])
  const [ready, setReady] = useState({ products: false, customers: false, sales: false })
  const [loadError, setLoadError] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const [message, setMessage] = useState('')
  const [receipt, setReceipt] = useState(null) // { id } of a saved or waiting sale

  // One ID per sale attempt. Kept until the sale is saved, so a retry reuses it.
  const saleIdRef = useRef(null)

  useEffect(() => {
    const onErr = (err) => {
      console.error(err)
      setLoadError('Could not load data. Check your internet connection.')
    }
    const mark = (key) => setReady((r) => ({ ...r, [key]: true }))
    const u1 = subscribeProducts(shopId, (l) => { setProducts(l); mark('products') }, onErr)
    const u2 = subscribeCustomers(shopId, (l) => { setCustomers(l); mark('customers') }, onErr)
    const u3 = subscribeSales(shopId, (l) => { setSales(l); mark('sales') }, onErr)
    return () => { u1(); u2(); u3() }
  }, [shopId])

  const loading = !(ready.products && ready.customers && ready.sales)

  // Stock that is already promised to sales waiting on this phone is not offered again.
  const availableProducts = useMemo(() => reserveStock(products, entries), [products, entries])

  const today = useMemo(() => {
    const key = todayKey()
    let count = 0
    let total = 0
    let received = 0
    for (const s of sales) {
      if (s.dateKey === key) {
        count += 1
        total += s.total || 0
        received += s.amountReceived || 0
      }
    }
    return { count, total, received }
  }, [sales])

  const receiptSale = useMemo(() => {
    if (!receipt) return null
    const waiting = entries.find((e) => e.id === receipt.id)
    if (waiting) {
      return { ...waiting.summary, createdAt: { toDate: () => new Date(waiting.createdAtLocal) } }
    }
    return sales.find((s) => s.id === receipt.id) || null
  }, [receipt, entries, sales])

  function openForm() {
    saleIdRef.current = newSaleId(shopId)
    setServerError('')
    setMessage('')
    setFormOpen(true)
  }

  function closeForm() {
    if (busy) return
    setFormOpen(false)
    setServerError('')
  }

  async function handleSubmit(input) {
    setBusy(true)
    setServerError('')
    const saleId = saleIdRef.current
    try {
      if (!navigator.onLine) {
        throw Object.assign(new Error('offline'), { code: 'unavailable' })
      }
      const result = await withTimeout(createSale(shopId, saleId, input, user.uid), 10000)
      saleIdRef.current = null
      setFormOpen(false)
      setReceipt({ id: result.id })
    } catch (err) {
      if (isConnectionProblem(err)) {
        // No usable connection: keep the sale safely on this phone and send it later.
        try {
          const summary = buildSummary(input, products, customers)
          await queueSale(shopId, saleId, input, user.uid, summary)
          saleIdRef.current = null
          setFormOpen(false)
          setReceipt({ id: saleId })
          setMessage('No internet: this sale is saved on this phone and will be sent automatically when the connection returns.')
        } catch (queueErr) {
          console.error(queueErr)
          setServerError('Could not save the sale on this phone. Please try again.')
        }
      } else {
        console.error(err)
        setServerError(friendlyError(err))
      }
    } finally {
      setBusy(false)
    }
  }

  function handleDiscard(entry) {
    const ok = window.confirm(
      'Discard this sale?\n\nIt will be removed from this phone and will NOT be saved. Only do this if the sale did not really happen, or if you will enter it again.'
    )
    if (ok) discard(entry.id)
  }

  return (
    <>
      <PageHeader
        title="Sales"
        subtitle="Record sales and print receipts"
        action={
          <button className="btn-sun" onClick={openForm}>
            <Plus size={20} /> New sale
          </button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Sales today" value={today.count}
          hint={pendingCount > 0 ? `+ ${pendingCount} waiting to sync` : undefined} />
        <StatCard label="Sales amount today" value={formatPKR(today.total)} />
        <StatCard label="Cash received today" value={formatPKR(today.received)} tone="ok" />
      </div>

      {message && <p role="status" className="mt-4 rounded-lg bg-warn-light p-3 text-sm text-warn">{message}</p>}
      {loadError && <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{loadError}</p>}

      {entries.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-lg font-semibold">Waiting to sync ({entries.length})</h2>
          <div className="space-y-3">
            {entries.map((e) => {
              const attention = e.status === STATUS.NEEDS_ATTENTION
              const s = e.summary || {}
              return (
                <div key={e.id} className={`card ${attention ? '!border-bad' : '!border-warn'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 font-semibold">
                        {attention ? <AlertTriangle size={18} className="text-bad" /> : <CloudOff size={18} className="text-warn" />}
                        {s.customerName || 'Sale'}
                      </p>
                      <p className="text-sm text-ink-soft">{formatDateTime(new Date(e.createdAtLocal))}</p>
                      <p className="mt-1 truncate text-sm text-ink-faint">
                        {(s.items || []).map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-base font-bold">{formatPKR(s.total)}</p>
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${attention ? 'bg-bad-light text-bad' : 'bg-warn-light text-warn'}`}>
                        {attention ? 'Needs attention' : e.status === STATUS.SYNCING ? 'Sending...' : 'Waiting to sync'}
                      </span>
                    </div>
                  </div>

                  {attention && (
                    <p className="mt-3 rounded-lg bg-bad-light p-3 text-sm text-bad">
                      {e.error || 'This sale could not be saved.'}
                      {' '}Fix the problem (for example add stock on the Products page), then press Try again. Or discard the sale.
                    </p>
                  )}

                  <div className="mt-3 flex gap-2">
                    <button className="btn-ghost flex-1" onClick={() => setReceipt({ id: e.id })}>
                      <Printer size={18} /> Receipt
                    </button>
                    {attention && (
                      <>
                        <button className="btn-primary flex-1" onClick={() => retry(e.id)}>Try again</button>
                        <button className="btn-ghost flex-1 text-bad" onClick={() => handleDiscard(e)}>Discard</button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div className="mt-5">
        <h2 className="mb-2 text-lg font-semibold">Recent sales</h2>
        {loading ? (
          <div className="flex justify-center py-10"><Loader2 size={28} className="animate-spin text-ink-soft" /></div>
        ) : sales.length === 0 ? (
          entries.length === 0 && (
            <EmptyState
              icon={ReceiptText}
              title="No sales yet"
              text="Press New sale to record your first sale."
              action={<button className="btn-sun" onClick={openForm}><Plus size={20} /> New sale</button>}
            />
          )
        ) : (
          <div className="space-y-3">
            {sales.map((s) => (
              <button
                key={s.id}
                onClick={() => setReceipt({ id: s.id })}
                className="card block w-full text-left hover:bg-canvas"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{s.invoiceNo} · {s.customerName}</p>
                    <p className="text-sm text-ink-soft">
                      {s.createdAt?.toDate ? formatDateTime(s.createdAt.toDate()) : 'Just now'}
                    </p>
                    <p className="mt-1 truncate text-sm text-ink-faint">
                      {(s.items || []).map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold">{formatPKR(s.total)}</p>
                    <p className="text-xs text-ink-soft">Received {formatPKR(s.amountReceived)}</p>
                    {s.balance > 0 ? (
                      <span className="mt-1 inline-block rounded-full bg-bad-light px-2.5 py-0.5 text-xs font-semibold text-bad">
                        Owes {formatPKR(s.balance)}
                      </span>
                    ) : (
                      <span className="mt-1 inline-block rounded-full bg-ok-light px-2.5 py-0.5 text-xs font-semibold text-ok">
                        Paid
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-faint">
                  <Printer size={14} /> Tap to view or print the receipt
                </p>
              </button>
            ))}
          </div>
        )}
        {sales.length >= 100 && (
          <p className="mt-3 text-center text-sm text-ink-faint">Showing the latest 100 sales. Full history will be in Reports.</p>
        )}
      </div>

      {formOpen && (
        <SaleForm
          products={availableProducts}
          customers={customers}
          busy={busy}
          serverError={serverError}
          onSubmit={handleSubmit}
          onClose={closeForm}
        />
      )}

      {receiptSale && (
        <Receipt sale={receiptSale} shopName={shop?.name || 'Shop'} onClose={() => setReceipt(null)} />
      )}
    </>
  )
}