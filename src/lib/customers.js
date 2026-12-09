import {
  collection,
  doc,
  query,
  orderBy,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase.js'

const col = (shopId) => collection(db, 'shops', shopId, 'customers')
const text = (v) => String(v ?? '').trim()

// Keeps digits and a leading "+", removes spaces, dashes and brackets.
export function cleanPhone(value) {
  const raw = text(value)
  const plus = raw.startsWith('+') ? '+' : ''
  return plus + raw.replace(/\D/g, '')
}

// Digits only, used for searching and for spotting duplicate numbers.
export function phoneDigits(value) {
  return String(value ?? '').replace(/\D/g, '')
}

/**
 * Checks the customer form. Returns { error } or { data }.
 * Totals (purchases, paid, balance) are never taken from the form.
 */
export function validateCustomer(form) {
  const name = text(form.name)
  if (name.length < 2) return { error: 'Enter the customer name.' }

  const phone = cleanPhone(form.phone)
  const digits = phoneDigits(phone)
  if (digits.length < 7 || digits.length > 15) {
    return { error: 'Enter a valid phone number (for example 0300 1234567).' }
  }

  return {
    data: {
      name,
      nameLower: name.toLowerCase(),
      phone,
      address: text(form.address),
    },
  }
}

// The promises below only finish once the server confirms. While offline the
// change is saved on the device and sent later, so screens must not wait on them.

export function createCustomer(shopId, data, uid) {
  return setDoc(doc(col(shopId)), {
    ...data,
    totalPurchases: 0,
    totalPaid: 0,
    balance: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: uid,
  })
}

// Edits name, phone and address only. Money fields are never touched here.
export function updateCustomer(shopId, customerId, data) {
  return updateDoc(doc(db, 'shops', shopId, 'customers', customerId), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export function deleteCustomer(shopId, customerId) {
  return deleteDoc(doc(db, 'shops', shopId, 'customers', customerId))
}

// Live list of this shop's customers (updates automatically, works offline).
export function subscribeCustomers(shopId, onData, onError) {
  const q = query(col(shopId), orderBy('nameLower'))
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  )
}