import {
  collection,
  doc,
  query,
  where,
  onSnapshot,
  runTransaction,
  increment,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase.js'
import { todayKey } from './format.js'
import { PAYMENT_METHODS, SaleError } from './sales.js'

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100
const text = (v) => String(v ?? '').trim()

// A new unique ID for a payment, created BEFORE saving so a retry or double
// tap can never record the same payment twice.
export function newPaymentId(shopId) {
  return doc(collection(db, 'shops', shopId, 'payments')).id
}

export function validatePayment(form, sale) {
  if (!sale) return { error: 'Choose which sale this payment is for.' }
  const amount = Number(form.amount)
  if (!(amount > 0)) return { error: 'Enter the amount received (more than Rs. 0).' }
  if (round2(amount) > round2(sale.balance || 0)) {
    return { error: `This sale only has Rs. ${Math.round(sale.balance || 0).toLocaleString('en-PK')} left to pay.` }
  }
  if (!PAYMENT_METHODS.includes(form.method)) return { error: 'Choose a payment method.' }
  return {
    data: {
      saleId: sale.id,
      amount: round2(amount),
      method: form.method,
      note: text(form.note),
    },
  }
}

/**
 * Records a later payment against one sale, all in ONE transaction:
 * payment record + sale balance + customer balance. Needs internet.
 */
export async function recordPayment(shopId, paymentId, input, uid) {
  const base = ['shops', shopId]
  const paymentRef = doc(db, ...base, 'payments', paymentId)
  const saleRef = doc(db, ...base, 'sales', input.saleId)

  return runTransaction(db, async (tx) => {
    // ---- 1. READ ----
    const existing = await tx.get(paymentRef)
    if (existing.exists()) return { id: paymentId, duplicate: true }

    const saleSnap = await tx.get(saleRef)
    if (!saleSnap.exists()) throw new SaleError('This sale no longer exists.')
    const sale = saleSnap.data()
    if (!sale.customerId) throw new SaleError('Walk-in sales have no balance to collect.')

    const customerRef = doc(db, ...base, 'customers', sale.customerId)
    const customerSnap = await tx.get(customerRef)
    if (!customerSnap.exists()) throw new SaleError('This customer no longer exists.')

    // ---- 2. CHECK against the real, latest balance ----
    const owed = round2(sale.balance || 0)
    if (owed <= 0) throw new SaleError('This sale is already fully paid.')
    if (round2(input.amount) > owed) {
      throw new SaleError(`This sale only has Rs. ${owed.toLocaleString('en-PK')} left to pay.`)
    }

    const newSaleBalance = round2(owed - input.amount)

    // ---- 3. WRITE ----
    tx.update(saleRef, {
      balance: newSaleBalance,
      amountReceived: round2((sale.amountReceived || 0) + input.amount),
    })
    tx.update(customerRef, {
      totalPaid: increment(input.amount),
      balance: increment(-input.amount),
      updatedAt: serverTimestamp(),
    })
    tx.set(paymentRef, {
      saleId: input.saleId,
      invoiceNo: sale.invoiceNo,
      customerId: sale.customerId,
      customerName: sale.customerName,
      amount: input.amount,
      method: input.method,
      note: input.note,
      type: 'payment',
      dateKey: todayKey(),
      createdAt: serverTimestamp(),
      by: uid,
    })

    return { id: paymentId, duplicate: false }
  })
}

// ---------- live lists ----------

const mapDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }))

export function subscribeCustomerSales(shopId, customerId, onData, onError) {
  const q = query(collection(db, 'shops', shopId, 'sales'), where('customerId', '==', customerId))
  return onSnapshot(q, (s) => onData(mapDocs(s)), onError)
}

export function subscribeCustomerPayments(shopId, customerId, onData, onError) {
  const q = query(collection(db, 'shops', shopId, 'payments'), where('customerId', '==', customerId))
  return onSnapshot(q, (s) => onData(mapDocs(s)), onError)
}

// All sales that still have money owing, across all customers.
export function subscribeOpenCredit(shopId, onData, onError) {
  const q = query(collection(db, 'shops', shopId, 'sales'), where('balance', '>', 0))
  return onSnapshot(q, (s) => onData(mapDocs(s)), onError)
}

// ---------- ledger and due dates ----------

const millis = (ts) => (ts?.toMillis ? ts.toMillis() : Date.now())

/**
 * Builds a customer's ledger: every sale (adds to what they owe) and every
 * payment (reduces it), oldest first, with a running balance.
 */
export function buildLedger(sales, payments) {
  const rows = []
  for (const s of sales) {
    rows.push({
      id: 'sale-' + s.id,
      time: millis(s.createdAt),
      order: 0,
      kind: 'sale',
      label: `Sale ${s.invoiceNo}`,
      detail: (s.items || []).map((i) => `${i.name} × ${i.quantity}`).join(', '),
      debit: s.total || 0,
      credit: 0,
      dueDate: s.dueDate || null,
    })
  }
  for (const p of payments) {
    rows.push({
      id: 'pay-' + p.id,
      time: millis(p.createdAt),
      order: 1, // a payment made with a sale is shown right after that sale
      kind: 'payment',
      label: p.type === 'sale' ? `Paid at sale ${p.invoiceNo}` : `Payment for ${p.invoiceNo}`,
      detail: [p.method, p.note].filter(Boolean).join(' · '),
      debit: 0,
      credit: p.amount || 0,
      dueDate: null,
    })
  }
  rows.sort((a, b) => a.time - b.time || a.order - b.order)

  let running = 0
  for (const r of rows) {
    running = round2(running + r.debit - r.credit)
    r.runningBalance = running
  }
  return rows
}

function daysBetween(fromKey, toKey) {
  const parse = (k) => {
    const [y, m, d] = k.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((parse(toKey) - parse(fromKey)) / 86400000)
}

export const UPCOMING_DAYS = 7

/**
 * Returns { status, days } for a sale's due date:
 *  'overdue'  (days = how many days late), 'upcoming' (days until due, within 7 days),
 *  'later' (due date more than 7 days away), or 'none' (no due date / nothing owed).
 */
export function dueInfo(sale, today = todayKey()) {
  if (!(sale.balance > 0) || !sale.dueDate) return { status: 'none', days: 0 }
  const diff = daysBetween(today, sale.dueDate)
  if (diff < 0) return { status: 'overdue', days: -diff }
  if (diff <= UPCOMING_DAYS) return { status: 'upcoming', days: diff }
  return { status: 'later', days: diff }
}