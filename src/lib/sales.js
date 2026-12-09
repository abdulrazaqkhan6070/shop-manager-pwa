import {
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  increment,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore'
import { db } from './firebase.js'
import { todayKey } from './format.js'

export const PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'Other']

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100
const text = (v) => String(v ?? '').trim()

// Error type for problems the shop owner should read (not technical errors).
// A SaleError is permanent: trying again will not fix it without the owner acting.
export class SaleError extends Error {}

// A new unique ID, created BEFORE saving. Saving the same ID twice is ignored,
// so a double tap or a retry can never create two sales.
export function newSaleId(shopId) {
  return doc(collection(db, 'shops', shopId, 'sales')).id
}

export function computeTotals(items, discount, received) {
  const subtotal = round2(
    items.reduce((sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0)
  )
  const disc = Number(discount) || 0
  const total = round2(subtotal - disc)
  const rec = Number(received) || 0
  const balance = round2(total - rec)
  return { subtotal, total, balance }
}

/**
 * Takes stock away from the products list for sales still waiting in the
 * offline outbox, so the same phone cannot sell the same item twice while offline.
 * Sales that "need attention" did not take any stock, so they are not counted.
 */
export function reserveStock(products, entries) {
  const held = {}
  for (const e of entries) {
    if (e.status !== 'pending' && e.status !== 'syncing') continue
    for (const i of e.input?.items || []) {
      held[i.productId] = (held[i.productId] || 0) + (Number(i.quantity) || 0)
    }
  }
  return products.map((p) =>
    held[p.id] ? { ...p, quantity: (p.quantity || 0) - held[p.id] } : p
  )
}

/**
 * Checks the sale form. Returns { error } or { data }.
 * productsById is used for a quick stock check; the server re-checks for real.
 */
export function validateSale(form, productsById) {
  const items = form.items || []
  if (items.length === 0) return { error: 'Add at least one product.' }

  const seen = new Set()
  const cleanItems = []
  for (const i of items) {
    const p = productsById[i.productId]
    if (!p) return { error: 'One of the products no longer exists. Remove it and try again.' }
    if (seen.has(i.productId)) return { error: `${p.name} is added twice. Combine it into one line.` }
    seen.add(i.productId)

    const quantity = Number(i.quantity)
    const unitPrice = Number(i.unitPrice)
    if (!Number.isInteger(quantity) || quantity < 1) {
      return { error: `Enter a whole quantity (1 or more) for ${p.name}.` }
    }
    if (!(unitPrice >= 0)) return { error: `Enter a valid price for ${p.name}.` }
    if (quantity > (p.quantity || 0)) {
      return { error: `Only ${Math.max(0, p.quantity || 0)} of ${p.name} available.` }
    }
    cleanItems.push({ productId: i.productId, quantity, unitPrice })
  }

  const discount = form.discount === '' || form.discount == null ? 0 : Number(form.discount)
  if (!(discount >= 0)) return { error: 'Discount cannot be negative.' }

  const { subtotal, total, balance } = computeTotals(cleanItems, discount, form.received)
  if (discount > subtotal) return { error: 'Discount cannot be more than the subtotal.' }
  if (!(total > 0)) return { error: 'The total must be more than Rs. 0.' }

  const received = form.received === '' || form.received == null ? 0 : Number(form.received)
  if (!(received >= 0)) return { error: 'Amount received cannot be negative.' }
  if (received > total) return { error: 'Amount received is more than the total.' }

  if (!PAYMENT_METHODS.includes(form.paymentMethod)) return { error: 'Choose a payment method.' }

  // Credit (unpaid balance) needs a real customer so we know who owes the money.
  if (balance > 0 && !form.customerId) {
    return { error: 'A walk-in customer must pay in full. Choose a customer to sell on credit.' }
  }

  let dueDate = null
  if (balance > 0 && form.dueDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.dueDate)) return { error: 'Enter a valid due date.' }
    if (form.dueDate < todayKey()) return { error: 'The due date cannot be in the past.' }
    dueDate = form.dueDate
  }

  return {
    data: {
      customerId: form.customerId || null,
      items: cleanItems,
      discount,
      received,
      paymentMethod: form.paymentMethod,
      dueDate,
      note: text(form.note),
    },
  }
}

/**
 * Saves a sale. Everything happens in ONE transaction: it either all saves or
 * nothing does. The transaction needs a connection to the server.
 *
 * meta (optional, used for sales that were made offline and are synced later):
 *   dateKey      the day the sale really happened, e.g. "2026-12-08"
 *   createdAtMs  the time the sale really happened, in milliseconds
 */
export async function createSale(shopId, saleId, input, uid, meta = {}) {
  const base = ['shops', shopId]
  const saleRef = doc(db, ...base, 'sales', saleId)
  const counterRef = doc(db, ...base, 'counters', 'sales')
  const customerRef = input.customerId ? doc(db, ...base, 'customers', input.customerId) : null
  const productRefs = input.items.map((i) => doc(db, ...base, 'products', i.productId))

  const offline = Boolean(meta.createdAtMs)
  const createdAt = offline ? Timestamp.fromMillis(meta.createdAtMs) : serverTimestamp()

  return runTransaction(db, async (tx) => {
    // ---- 1. READ everything first ----
    const existing = await tx.get(saleRef)
    if (existing.exists()) {
      // This sale was already saved (double tap or retry): do nothing.
      return { id: saleId, invoiceNo: existing.data().invoiceNo, duplicate: true }
    }
    const counterSnap = await tx.get(counterRef)
    const customerSnap = customerRef ? await tx.get(customerRef) : null
    const productSnaps = await Promise.all(productRefs.map((r) => tx.get(r)))

    if (customerRef && !customerSnap.exists()) {
      throw new SaleError('This customer no longer exists.')
    }

    // ---- 2. CHECK stock against the real, latest numbers ----
    const lines = input.items.map((item, idx) => {
      const snap = productSnaps[idx]
      if (!snap.exists()) throw new SaleError('A product in this sale no longer exists.')
      const p = snap.data()
      if (item.quantity > (p.quantity || 0)) {
        throw new SaleError(`Only ${p.quantity || 0} of ${p.name} left in stock.`)
      }
      return {
        productId: item.productId,
        name: p.name,
        brand: p.brand || '',
        model: p.model || '',
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        unitCost: p.purchasePrice || 0,
        lineTotal: round2(item.quantity * item.unitPrice),
      }
    })

    const { subtotal, total, balance } = computeTotals(lines, input.discount, input.received)
    if (balance > 0 && !customerRef) {
      throw new SaleError('A walk-in customer must pay in full.')
    }

    const last = counterSnap.exists() ? counterSnap.data().last || 0 : 0
    const number = last + 1
    const invoiceNo = 'INV-' + String(number).padStart(4, '0')
    const dateKey = meta.dateKey || todayKey()
    const customer = customerSnap ? customerSnap.data() : null

    // ---- 3. WRITE everything ----
    tx.set(counterRef, { last: number })

    tx.set(saleRef, {
      invoiceNo,
      customerId: input.customerId || null,
      customerName: customer ? customer.name : 'Walk-in Customer',
      customerPhone: customer ? customer.phone : '',
      items: lines,
      subtotal,
      discount: input.discount,
      total,
      amountReceived: input.received,
      balance,
      paymentMethod: input.paymentMethod,
      dueDate: input.dueDate,
      note: input.note,
      dateKey,
      status: 'completed',
      offline,
      syncedAt: serverTimestamp(),
      createdAt,
      by: uid,
    })

    lines.forEach((line, idx) => {
      tx.update(productRefs[idx], {
        quantity: increment(-line.quantity),
        updatedAt: serverTimestamp(),
      })
      tx.set(doc(collection(db, ...base, 'stockMovements')), {
        productId: line.productId,
        productName: line.name,
        change: -line.quantity,
        reason: 'sale',
        saleId,
        dateKey,
        createdAt,
        by: uid,
      })
    })

    if (input.received > 0) {
      tx.set(doc(collection(db, ...base, 'payments')), {
        saleId,
        invoiceNo,
        customerId: input.customerId || null,
        customerName: customer ? customer.name : 'Walk-in Customer',
        amount: input.received,
        method: input.paymentMethod,
        type: 'sale',
        dateKey,
        createdAt,
        by: uid,
      })
    }

    if (customerRef) {
      tx.update(customerRef, {
        totalPurchases: increment(total),
        totalPaid: increment(input.received),
        balance: increment(balance),
        updatedAt: serverTimestamp(),
      })
    }

    return { id: saleId, invoiceNo, duplicate: false }
  })
}

// Live list of the latest sales (newest first).
export function subscribeSales(shopId, onData, onError, max = 100) {
  const q = query(
    collection(db, 'shops', shopId, 'sales'),
    orderBy('createdAt', 'desc'),
    limit(max)
  )
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  )
}