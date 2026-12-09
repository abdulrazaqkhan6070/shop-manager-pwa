import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { listEntries, subscribeOutbox, STATUS } from '../lib/outbox.js'
import { syncShop, retryEntry, discardEntry } from '../lib/sync.js'

const SyncContext = createContext(null)
const SYNC_EVERY_MS = 30000

export function SyncProvider({ children }) {
  const { user, shopId, shop } = useAuth()
  const canSync = Boolean(user && shopId && shop?.status === 'active')

  const [online, setOnline] = useState(navigator.onLine)
  const [entries, setEntries] = useState([])
  const [syncing, setSyncing] = useState(false)
  const [storageError, setStorageError] = useState('')

  const refresh = useCallback(async () => {
    if (!shopId) {
      setEntries([])
      return
    }
    try {
      setEntries(await listEntries(shopId))
      setStorageError('')
    } catch (err) {
      console.error(err)
      setStorageError('This browser cannot store sales for offline use.')
    }
  }, [shopId])

  // Keep the list of waiting sales up to date.
  useEffect(() => {
    refresh()
    return subscribeOutbox(refresh)
  }, [refresh])

  const syncNow = useCallback(async () => {
    if (!canSync) return null
    setSyncing(true)
    try {
      return await syncShop(shopId)
    } finally {
      setSyncing(false)
      refresh()
    }
  }, [canSync, shopId, refresh])

  // Sync when the app opens and every 30 seconds.
  useEffect(() => {
    if (!canSync) return undefined
    syncNow()
    const timer = setInterval(syncNow, SYNC_EVERY_MS)
    return () => clearInterval(timer)
  }, [canSync, syncNow])

  // Sync when the connection returns or when the app comes back to the screen.
  useEffect(() => {
    const goOnline = () => {
      setOnline(true)
      syncNow()
    }
    const goOffline = () => setOnline(false)
    const visible = () => {
      if (document.visibilityState === 'visible') syncNow()
    }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [syncNow])

  const pendingCount = entries.filter(
    (e) => e.status === STATUS.PENDING || e.status === STATUS.SYNCING
  ).length
  const attentionCount = entries.filter((e) => e.status === STATUS.NEEDS_ATTENTION).length

  const value = {
    online,
    entries,
    pendingCount,
    attentionCount,
    syncing,
    storageError,
    syncNow,
    retry: (id) => retryEntry(shopId, id),
    discard: (id) => discardEntry(id),
  }

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}

export function useSync() {
  const ctx = useContext(SyncContext)
  if (!ctx) throw new Error('useSync must be used inside SyncProvider')
  return ctx
}