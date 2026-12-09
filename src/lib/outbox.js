// Offline outbox: sales that are waiting to be sent to Firebase.
// Kept in this device's IndexedDB, so they survive closing the app or a restart.

const DB_NAME = 'shop-manager-outbox'
const STORE = 'sales'

export const STATUS = {
  PENDING: 'pending',                 // waiting to be sent
  SYNCING: 'syncing',                 // being sent right now
  NEEDS_ATTENTION: 'needs_attention', // could not be saved, the owner must act
}

const listeners = new Set()
let channel = null
try {
  channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('shop-manager-outbox') : null
} catch (e) {
  channel = null
}
// Another open tab changed the outbox: tell our own screens to refresh.
if (channel) channel.onmessage = () => listeners.forEach((fn) => fn())

function notify() {
  listeners.forEach((fn) => fn())
  if (channel) channel.postMessage('changed')
}

let dbPromise = null
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in globalThis)) {
        reject(new Error('This browser cannot store data offline.'))
        return
      }
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' })
          store.createIndex('shopId', 'shopId', { unique: false })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => {
        dbPromise = null
        reject(req.error)
      }
    })
  }
  return dbPromise
}

function transact(mode, work) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        let result
        work(tx.objectStore(STORE), (value) => { result = value })
        tx.oncomplete = () => resolve(result)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
  )
}

// Saves a new waiting sale. entry must have a unique "id" and a "shopId".
export async function addEntry(entry) {
  await transact('readwrite', (store) => { store.add(entry) })
  notify()
}

// All waiting sales of one shop, oldest first.
export async function listEntries(shopId) {
  const rows = await transact('readonly', (store, setResult) => {
    const req = store.index('shopId').getAll(shopId)
    req.onsuccess = () => setResult(req.result)
  })
  return (rows || []).sort((a, b) => a.createdAtLocal - b.createdAtLocal)
}

// Changes some fields of a waiting sale (read and write in one safe step).
export async function updateEntry(id, patch) {
  await transact('readwrite', (store) => {
    const req = store.get(id)
    req.onsuccess = () => {
      if (req.result) store.put({ ...req.result, ...patch })
    }
  })
  notify()
}

export async function removeEntry(id) {
  await transact('readwrite', (store) => { store.delete(id) })
  notify()
}

// Calls fn whenever the outbox changes. Returns a function that stops listening.
export function subscribeOutbox(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}