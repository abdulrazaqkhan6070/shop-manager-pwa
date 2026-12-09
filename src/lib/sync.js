import { createSale, SaleError } from './sales.js'
import { todayKey } from './format.js'
import { STATUS, addEntry, listEntries, updateEntry, removeEntry } from './outbox.js'

// One sync at a time per shop on this device.
const running = new Set()

// True when a failure only means "no connection / try again later".
export function isNetworkError(err) {
  const code = err?.code || ''
  return (
    !navigator.onLine ||
    err?.name === 'TypeError' ||
    ['unavailable', 'deadline-exceeded', 'failed-precondition', 'cancelled', 'aborted'].includes(code)
  )
}

/**
 * Puts a sale in the outbox. "summary" is a small description used only to show
 * the waiting sale on screen: { customerName, total, items: [{ name, quantity }] }.
 * Saving the same sale ID twice (double tap) is ignored.
 */
export async function queueSale(shopId, saleId, input, uid, summary) {
  const existing = await listEntries(shopId)
  const found = existing.find((e) => e.id === saleId)
  if (found) return found

  const entry = {
    id: saleId,
    shopId,
    uid,
    input,
    summary,
    status: STATUS.PENDING,
    createdAtLocal: Date.now(), // the real time of the sale, kept when it syncs later
    dateKey: todayKey(),        // the real day of the sale (Karachi time)
    attempts: 0,
    error: '',
  }
  await addEntry(entry)
  return entry
}

/**
 * Sends every waiting sale of this shop to Firebase, oldest first.
 * Returns { synced, attention, waiting }.
 */
export async function syncShop(shopId) {
  const result = { synced: 0, attention: 0, waiting: 0, skipped: false }
  if (!shopId || running.has(shopId)) {
    result.skipped = true
    return result
  }
  running.add(shopId)

  try {
    // A sale left as "syncing" by an app that was closed halfway goes back to waiting.
    const all = await listEntries(shopId)
    for (const e of all) {
      if (e.status === STATUS.SYNCING) await updateEntry(e.id, { status: STATUS.PENDING })
    }

    const queue = (await listEntries(shopId)).filter((e) => e.status === STATUS.PENDING)

    for (let i = 0; i < queue.length; i += 1) {
      const entry = queue[i]

      if (!navigator.onLine) {
        result.waiting += queue.length - i
        break
      }

      await updateEntry(entry.id, { status: STATUS.SYNCING, attempts: (entry.attempts || 0) + 1 })

      try {
        await createSale(shopId, entry.id, entry.input, entry.uid, {
          dateKey: entry.dateKey,
          createdAtMs: entry.createdAtLocal,
        })
        await removeEntry(entry.id)
        result.synced += 1
      } catch (err) {
        if (err instanceof SaleError) {
          // A real problem (for example not enough stock now). The owner must decide.
          await updateEntry(entry.id, { status: STATUS.NEEDS_ATTENTION, error: err.message })
          result.attention += 1
        } else if (err?.code === 'permission-denied') {
          await updateEntry(entry.id, {
            status: STATUS.NEEDS_ATTENTION,
            error: 'Not allowed to save this sale. Your shop may be paused. Contact support.',
          })
          result.attention += 1
        } else if (isNetworkError(err)) {
          // Connection problem: keep it, stop for now, try again later.
          await updateEntry(entry.id, { status: STATUS.PENDING, error: 'Waiting for a connection.' })
          result.waiting += queue.length - i
          break
        } else {
          console.error(err)
          await updateEntry(entry.id, {
            status: STATUS.NEEDS_ATTENTION,
            error: 'This sale could not be saved. Please try again.',
          })
          result.attention += 1
        }
      }
    }
  } finally {
    running.delete(shopId)
  }
  return result
}

// The owner presses "Try again" on a sale that needed attention.
export async function retryEntry(shopId, entryId) {
  await updateEntry(entryId, { status: STATUS.PENDING, error: '' })
  return syncShop(shopId)
}

// The owner decides to throw a waiting sale away. It is removed from this phone.
export function discardEntry(entryId) {
  return removeEntry(entryId)
}