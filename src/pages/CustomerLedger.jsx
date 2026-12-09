import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { doc, onSnapshot } from 'firebase/firestore'
import { ArrowLeft, Phone, MapPin, Wallet, Loader2 } from 'lucide-react'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import PaymentForm from '../components/PaymentForm.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { db } from '../lib/firebase.js'
import { SaleError } from '../lib/sales.js'
import {
  subscribeCustomerSales,
  subscribeCustomerPayments,
  newPaymentId,
  recordPayment,
  buildLedger,
  dueInfo,
} from '../lib/credit.js'
import { formatPKR, formatDate, formatDateTime } from '../lib/format.js'

function friendlyError(err) {
  if (err instanceof SaleError) return err.message
  const code = err?.code || ''
  if (code === 'unavailable' || code === 'deadline-exceeded' || !navigator.onLine) {
    return 'No internet connection. Please connect and press Save payment again.'
  }
  if (code === 'permission-denied') return 'Not allowed. Your shop may be paused.'
  if (code === 'aborted' || code === 'failed-precondition') {
    return 'Another phone changed this at the same moment. Please press Save payment again.'
  }
  return 'Could not save the payment. Please try again.'
}

export function DueBadge({ sale }) {
  const info = dueInfo(sale)
  if (info.status === 'overdue') {
    return <span className="rounded-full bg-bad-light px-2.5 py-0.5 text-xs font-semibold text-bad">Overdue by {info.days} day{info.days === 1 ? '' : 's'}</span>
  }
  if (info.status === 'upcoming') {
    return <span className="rounded-full bg-warn-light px-2.5 py-0.5 text-xs font-semibold text-warn">
      {info.days === 0 ? 'Due today' : `Due in ${info.days} day${info.days === 1 ? '' : 's'}`}
    </span>
  }
  if (info.status === 'later') {
    return <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold text-ink-soft">Due {formatDate(sale.dueDate)}</span>
  }
  return <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-semibold text-ink-soft">No due date</span>
}

export default function CustomerLedger() {
  const { customerId } = useParams()
  const { shopId, user } = useAuth()

  const [customer, setCustomer] = useState(null)
  const [customerLoaded, setCustomerLoaded] = useState(false)
  const [sales, setSales] = useState([])
  const [payments, setPayments] = useState([])
  const [ready, setReady] = useState({ sales: false, payments: false })
  const [loadError, setLoadError] = useState('')

  const [payOpen, setPayOpen] = useState(false)
  const [initialSaleId, setInitialSaleId] = useState('')
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState('')
  const [message, setMessage] = useState('')
  const paymentIdRef = useRef(null)

  useEffect(() => {
    const onErr = (err) => {
      console.error(err)
      setLoadError('Could not load this customer. Check your internet connection.')
    }
    const unsubCustomer = onSnapshot(
      doc(db, 'shops', shopId, 'customers', customerId),
      (snap) => {
        setCustomer(snap.exists() ? { id: snap.id, ...snap.data() } : null)
        setCustomerLoaded(true)
      },
      onErr
    )
    const unsubSales = subscribeCustomerSales(
      shopId, customerId,
      (l) => { setSales(l); setReady((r) => ({ ...r, sales: true })) },
      onErr
    )
    const unsubPays = subscribeCustomerPayments(
      shopId, customerId,
      (l) => { setPayments(l); setReady((r) => ({ ...r, payments: true })) },
      onErr
    )
    return () => { unsubCustomer(); unsubSales(); unsubPays() }
  }, [shopId, customerId])

  const loading = !(customerLoaded && ready.sales && ready.payments)

  const openSales = useMemo(
    () =>
      sales
        .filter((s) => (s.balance || 0) > 0)
        .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31')),
    [sales]
  )

  const ledger = useMemo(() => buildLedger(sales, payments), [sales, payments])

  function openPayment(saleId = '') {
    paymentIdRef.current = newPaymentId(shopId)
    setInitialSaleId(saleId)
    setServerError('')
    setMessage('')
    setPayOpen(true)
  }

  function closePayment() {
    if (busy) return
    setPayOpen(false)
    setServerError('')
  }

  async function handleSubmit(input) {
    setBusy(true)
    setServerError('')
    try {
      const result = await recordPayment(shopId, paymentIdRef.current, input, user.uid)
      paymentIdRef.current = null
      setPayOpen(false)
      setMessage(result.duplicate ? 'This payment was already saved.' : 'Payment saved.')
    } catch (err) {
      console.error(err)
      setServerError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 size={28} className="animate-spin text-ink-soft" /></div>
  }

  if (loadError && !customer) {
    return <p role="alert" className="rounded-lg bg-bad-light p-3 text-sm text-bad">{loadError}</p>
  }

  if (!customer) {
    return (
      <>
        <Link to="/customers" className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-ink-soft">
          <ArrowLeft size={18} /> Customers
        </Link>
        <EmptyState title="Customer not found" text="This customer may have been deleted." />
      </>
    )
  }

  return (
    <>
      <Link to="/customers" className="mb-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-ink-soft">
        <ArrowLeft size={18} /> Customers
      </Link>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{customer.name}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-ink-soft"><Phone size={16} /> {customer.phone}</p>
          {customer.address && (
            <p className="mt-0.5 flex items-center gap-1.5 text-ink-soft"><MapPin size={16} /> {customer.address}</p>
          )}
        </div>
        <button className="btn-sun disabled:opacity-50" disabled={openSales.length === 0} onClick={() => openPayment()}>
          <Wallet size={20} /> Record payment
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Total purchases" value={formatPKR(customer.totalPurchases)} />
        <StatCard label="Total paid" value={formatPKR(customer.totalPaid)} tone="ok" />
        <StatCard label="Balance owed" value={formatPKR(customer.balance)} tone={(customer.balance || 0) > 0 ? 'bad' : 'default'} />
      </div>

      {message && <p role="status" className="mt-4 rounded-lg bg-ok-light p-3 text-sm text-ok">{message}</p>}
      {loadError && <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{loadError}</p>}

      <section className="mt-6">
        <h2 className="mb-2 text-lg font-semibold">Unpaid sales</h2>
        {openSales.length === 0 ? (
          <p className="card text-ink-soft">Nothing owed. All sales are fully paid.</p>
        ) : (
          <div className="space-y-3">
            {openSales.map((s) => (
              <div key={s.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{s.invoiceNo}</p>
                    <p className="text-sm text-ink-soft">
                      Total {formatPKR(s.total)} · paid {formatPKR(s.amountReceived)}
                    </p>
                    {s.dueDate && <p className="text-xs text-ink-faint">Due {formatDate(s.dueDate)}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold text-bad">{formatPKR(s.balance)}</p>
                    <div className="mt-1"><DueBadge sale={s} /></div>
                  </div>
                </div>
                <button className="btn-ghost mt-3 w-full" onClick={() => openPayment(s.id)}>
                  <Wallet size={18} /> Record payment for {s.invoiceNo}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-lg font-semibold">Ledger</h2>
        {ledger.length === 0 ? (
          <EmptyState title="No activity yet" text="Sales and payments for this customer will appear here." />
        ) : (
          <div className="card divide-y divide-line !p-0">
            {ledger.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-medium">{r.label}</p>
                  <p className="text-xs text-ink-faint">{formatDateTime(new Date(r.time))}</p>
                  {r.detail && <p className="truncate text-sm text-ink-soft">{r.detail}</p>}
                </div>
                <div className="shrink-0 text-right">
                  {r.debit > 0 && <p className="font-semibold text-bad">+ {formatPKR(r.debit)}</p>}
                  {r.credit > 0 && <p className="font-semibold text-ok">- {formatPKR(r.credit)}</p>}
                  <p className="text-xs text-ink-faint">Balance {formatPKR(r.runningBalance)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-ink-faint">Red adds to what the customer owes. Green is a payment received.</p>
      </section>

      {payOpen && (
        <PaymentForm
          customerName={customer.name}
          openSales={openSales}
          initialSaleId={initialSaleId}
          busy={busy}
          serverError={serverError}
          onSubmit={handleSubmit}
          onClose={closePayment}
        />
      )}
    </>
  )
}