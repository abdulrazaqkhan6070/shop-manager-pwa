import { collection, query, where, orderBy, getDocs } from 'firebase/firestore'
import { db } from './firebase.js'

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

async function fetchRange(shopId, name, fromKey, toKey) {
  const q = query(
    collection(db, 'shops', shopId, name),
    where('dateKey', '>=', fromKey),
    where('dateKey', '<=', toKey),
    orderBy('dateKey', 'asc')
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

// Loads everything needed for a report between two dates (inclusive).
// fromKey / toKey look like "2026-12-01".
export async function fetchReportData(shopId, fromKey, toKey) {
  const [sales, payments, purchases, expenses] = await Promise.all([
    fetchRange(shopId, 'sales', fromKey, toKey),
    fetchRange(shopId, 'payments', fromKey, toKey),
    fetchRange(shopId, 'purchases', fromKey, toKey),
    fetchRange(shopId, 'expenses', fromKey, toKey),
  ])
  return { sales, payments, purchases, expenses }
}

/**
 * Turns the raw records into report numbers.
 *
 *  revenue       = total value of sales made in the period (paid or not)
 *  cashReceived  = money actually received in the period (including payments
 *                  on older credit sales)
 *  creditGiven   = part of the period's sales NOT paid at the time of sale
 */
export function summarize({ sales, payments, purchases, expenses }) {
  const sum = (list, pick) => round2(list.reduce((t, x) => t + (Number(pick(x)) || 0), 0))

  const revenue = sum(sales, (s) => s.total)
  const discounts = sum(sales, (s) => s.discount)

  const cashReceived = sum(payments, (p) => p.amount)
  const cashAtSale = sum(payments.filter((p) => p.type === 'sale'), (p) => p.amount)
  const laterPayments = round2(cashReceived - cashAtSale)
  const creditGiven = round2(revenue - cashAtSale)

  // Cash received split by payment method
  const byMethodMap = {}
  for (const p of payments) {
    byMethodMap[p.method] = round2((byMethodMap[p.method] || 0) + (p.amount || 0))
  }
  const byMethod = Object.entries(byMethodMap).sort((a, b) => b[1] - a[1])

  // Cost of the goods sold (uses the purchase price saved on each sale line)
  let costOfGoods = 0
  const productMap = {}
  for (const s of sales) {
    for (const i of s.items || []) {
      costOfGoods += (i.unitCost || 0) * (i.quantity || 0)
      const row = productMap[i.productId] || { name: i.name, quantity: 0, revenue: 0 }
      row.quantity += i.quantity || 0
      row.revenue = round2(row.revenue + (i.lineTotal || 0))
      productMap[i.productId] = row
    }
  }
  costOfGoods = round2(costOfGoods)
  // Revenue is after discounts, so profit is too.
  const grossProfit = round2(revenue - costOfGoods)

  const bestSellers = Object.values(productMap)
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 10)

  const purchasesTotal = sum(purchases, (p) => p.totalCost)
  const expensesTotal = sum(expenses, (e) => e.amount)

  // Per-day totals (for charts and the daily report)
  const dayMap = {}
  const day = (key) => (dayMap[key] ||= { dateKey: key, sales: 0, count: 0, cash: 0 })
  for (const s of sales) {
    const d = day(s.dateKey)
    d.sales = round2(d.sales + (s.total || 0))
    d.count += 1
  }
  for (const p of payments) {
    const d = day(p.dateKey)
    d.cash = round2(d.cash + (p.amount || 0))
  }
  const daily = Object.values(dayMap).sort((a, b) => a.dateKey.localeCompare(b.dateKey))

  return {
    salesCount: sales.length,
    revenue,
    discounts,
    cashReceived,
    cashAtSale,
    laterPayments,
    creditGiven,
    byMethod,
    costOfGoods,
    grossProfit,
    bestSellers,
    purchasesTotal,
    expensesTotal,
    daily,
  }
}