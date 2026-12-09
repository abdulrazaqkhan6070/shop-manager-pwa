import {
  collection,
  doc,
  query,
  where,
  orderBy,
  onSnapshot,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase.js'
import { todayKey } from './format.js'

export const EXPENSE_CATEGORIES = [
  'Shop Rent',
  'Electricity & Utilities',
  'Salaries & Wages',
  'Transport & Delivery',
  'Shop Supplies',
  'Repairs & Maintenance',
  'Other',
]

const col = (shopId) => collection(db, 'shops', shopId, 'expenses')
const text = (v) => String(v ?? '').trim()

/**
 * Checks the expense form. Returns { error } or { data }.
 */
export function validateExpense(form) {
  if (!EXPENSE_CATEGORIES.includes(form.category)) return { error: 'Choose a category.' }

  const amount = Number(form.amount)
  if (!(amount > 0)) return { error: 'Enter the amount (more than Rs. 0).' }

  const date = text(form.date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Choose the date of the expense.' }
  if (date > todayKey()) return { error: 'The date cannot be in the future.' }

  return {
    data: {
      category: form.category,
      description: text(form.description),
      amount: Math.round(amount * 100) / 100,
      dateKey: date,
    },
  }
}

// The promises below only finish once the server confirms. While offline the
// change is saved on the device and sent later, so screens must not wait on them.

export function createExpense(shopId, data, uid) {
  return setDoc(doc(col(shopId)), {
    ...data,
    createdAt: serverTimestamp(),
    by: uid,
  })
}

export function deleteExpense(shopId, expenseId) {
  return deleteDoc(doc(db, 'shops', shopId, 'expenses', expenseId))
}

// Live list of expenses between two dates (inclusive), newest first.
// fromKey / toKey look like "2026-12-01".
export function subscribeExpenses(shopId, fromKey, toKey, onData, onError) {
  const q = query(
    col(shopId),
    where('dateKey', '>=', fromKey),
    where('dateKey', '<=', toKey),
    orderBy('dateKey', 'desc')
  )
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  )
}