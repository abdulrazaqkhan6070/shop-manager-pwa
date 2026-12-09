import {
  collection,
  doc,
  query,
  orderBy,
  onSnapshot,
  writeBatch,
  updateDoc,
  deleteDoc,
  increment,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase.js'
import { todayKey } from './format.js'

// Suggestions shown when a shop has not created its own categories yet.
// A shop can type any category it likes; it is not limited to this list.
export const STARTER_CATEGORIES = [
  'General',
  'Food & Grocery',
  'Clothing',
  'Electronics',
  'Hardware',
  'Stationery',
  'Other',
]

// Kept so older screens keep working until they are updated.
export const CATEGORIES = STARTER_CATEGORIES

// Every collection lives under the shop: shops/{shopId}/{name}
const col = (shopId, name) => collection(db, 'shops', shopId, name)
const text = (v) => String(v ?? '').trim()
const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v))

/**
 * Checks the product form. Returns { error } or { data }.
 * Quantity is only accepted for NEW products (opening stock).
 */
export function validateProduct(form, { isNew }) {
  const name = text(form.name)
  if (name.length < 2) return { error: 'Enter the product name.' }

  const category = text(form.category)
  if (category.length < 2) return { error: 'Enter a category (for example General).' }
  if (category.length > 40) return { error: 'The category name is too long (40 letters at most).' }

  const purchasePrice = num(form.purchasePrice)
  const sellingPrice = num(form.sellingPrice)
  const lowStockThreshold = num(form.lowStockThreshold)

  if (!(purchasePrice >= 0)) return { error: 'Enter a valid purchase price (0 or more).' }
  if (!(sellingPrice >= 0)) return { error: 'Enter a valid selling price (0 or more).' }
  if (!Number.isInteger(lowStockThreshold) || lowStockThreshold < 0) {
    return { error: 'Low-stock alert must be a whole number (0 or more).' }
  }

  const data = {
    name,
    nameLower: name.toLowerCase(),
    category,
    brand: text(form.brand),
    model: text(form.model),
    purchasePrice,
    sellingPrice,
    lowStockThreshold,
    description: text(form.description),
  }

  if (isNew) {
    const quantity = num(form.quantity)
    if (!Number.isInteger(quantity) || quantity < 0) {
      return { error: 'Opening stock must be a whole number (0 or more).' }
    }
    data.quantity = quantity
  }
  return { data }
}

export function validateRestock(form) {
  const quantity = num(form.quantity)
  const unitCost = num(form.unitCost)
  if (!Number.isInteger(quantity) || quantity < 1) {
    return { error: 'Quantity must be a whole number, at least 1.' }
  }
  if (!(unitCost >= 0)) return { error: 'Enter a valid cost per item (0 or more).' }
  return {
    data: {
      quantity,
      unitCost,
      supplier: text(form.supplier),
      note: text(form.note),
    },
  }
}

// NOTE: these return a promise that only finishes once the server confirms.
// When the phone is offline the change is saved on the device and sent later,
// so the screens must NOT wait for these promises before closing the form.

export function createProduct(shopId, data, uid) {
  const ref = doc(col(shopId, 'products'))
  const batch = writeBatch(db)
  batch.set(ref, {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: uid,
  })
  if (data.quantity > 0) {
    batch.set(doc(col(shopId, 'stockMovements')), {
      productId: ref.id,
      productName: data.name,
      change: data.quantity,
      reason: 'opening',
      dateKey: todayKey(),
      createdAt: serverTimestamp(),
      by: uid,
    })
  }
  return batch.commit()
}

// Edits details only. Quantity is never changed here.
export function updateProduct(shopId, productId, data) {
  return updateDoc(doc(db, 'shops', shopId, 'products', productId), {
    ...data,
    updatedAt: serverTimestamp(),
  })
}

export function deleteProduct(shopId, productId) {
  return deleteDoc(doc(db, 'shops', shopId, 'products', productId))
}

// Adds stock safely: increment() adds to whatever the latest quantity is,
// so two phones restocking at the same time never overwrite each other.
export function restockProduct(shopId, product, input, uid) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'shops', shopId, 'products', product.id), {
    quantity: increment(input.quantity),
    purchasePrice: input.unitCost,
    updatedAt: serverTimestamp(),
  })
  batch.set(doc(col(shopId, 'purchases')), {
    productId: product.id,
    productName: product.name,
    quantity: input.quantity,
    unitCost: input.unitCost,
    totalCost: input.quantity * input.unitCost,
    supplier: input.supplier,
    note: input.note,
    dateKey: todayKey(),
    createdAt: serverTimestamp(),
    by: uid,
  })
  batch.set(doc(col(shopId, 'stockMovements')), {
    productId: product.id,
    productName: product.name,
    change: input.quantity,
    reason: 'purchase',
    dateKey: todayKey(),
    createdAt: serverTimestamp(),
    by: uid,
  })
  return batch.commit()
}

// Live list of this shop's products (updates automatically, works offline).
export function subscribeProducts(shopId, onData, onError) {
  const q = query(col(shopId, 'products'), orderBy('nameLower'))
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  )
}