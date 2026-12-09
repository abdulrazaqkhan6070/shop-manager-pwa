import { createContext, useContext, useEffect, useState } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { auth, db } from '../lib/firebase.js'

const AuthContext = createContext(null)

// A small copy of the account details is kept on this device so the app can
// still open with no internet. It holds no passwords. Firebase's security rules
// still decide what data can really be read or written.
const cacheKey = (uid) => `shop-manager:account:${uid}`

function readCache(uid) {
  try {
    const raw = localStorage.getItem(cacheKey(uid))
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}

function writeCache(uid, account) {
  try {
    const slim = {
      profile: account.profile
        ? { shopId: account.profile.shopId, role: account.profile.role, email: account.profile.email }
        : null,
      shop: account.shop
        ? { id: account.shop.id, name: account.shop.name, status: account.shop.status }
        : null,
      isAdmin: account.isAdmin,
    }
    localStorage.setItem(cacheKey(uid), JSON.stringify(slim))
  } catch (e) {
    /* storage full or blocked: the app still works online */
  }
}

function clearCache(uid) {
  try {
    localStorage.removeItem(cacheKey(uid))
  } catch (e) {
    /* ignore */
  }
}

async function fetchAccount(u) {
  const [profileSnap, adminSnap] = await Promise.all([
    getDoc(doc(db, 'users', u.uid)),
    getDoc(doc(db, 'platformAdmins', u.uid)),
  ])
  const profile = profileSnap.exists() ? profileSnap.data() : null

  let shop = null
  if (profile?.shopId) {
    const shopSnap = await getDoc(doc(db, 'shops', profile.shopId))
    shop = shopSnap.exists() ? { id: shopSnap.id, ...shopSnap.data() } : null
  }
  return { profile, shop, isAdmin: adminSnap.exists() }
}

// True when a failure only means "no connection right now".
function looksOffline(err) {
  const code = err?.code || ''
  return !navigator.onLine || code === 'unavailable' || code === 'deadline-exceeded'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)       // the signed-in login
  const [profile, setProfile] = useState(null) // users/{uid}: shopId + role
  const [shop, setShop] = useState(null)       // shops/{shopId}: name + status
  const [isAdmin, setIsAdmin] = useState(false) // true only for you (platform admin)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false

    function apply(u, account) {
      setUser(u)
      setProfile(account.profile)
      setShop(account.shop)
      setIsAdmin(account.isAdmin)
      setLoadError('')
    }

    // silent = a quiet refresh in the background (no loading screen).
    async function load(u, silent) {
      if (!silent) {
        setLoading(true)
        setLoadError('')
      }
      try {
        const account = await fetchAccount(u)
        if (cancelled) return
        apply(u, account)
        writeCache(u.uid, account)
      } catch (err) {
        if (cancelled) return
        console.error(err)
        const cached = looksOffline(err) ? readCache(u.uid) : null
        if (cached) {
          apply(u, cached) // offline: use the copy saved on this device
        } else if (!silent) {
          setUser(u)
          setProfile(null)
          setShop(null)
          setIsAdmin(false)
          setLoadError(
            'Could not load your account. Check your internet connection and try again.'
          )
        }
      } finally {
        if (!cancelled && !silent) setLoading(false)
      }
    }

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (!u) {
        setUser(null)
        setProfile(null)
        setShop(null)
        setIsAdmin(false)
        setLoadError('')
        setLoading(false)
        return
      }
      load(u, false)
    })

    // When the connection returns, check the account again in the background
    // (for example, to notice that a shop has been paused).
    const refresh = () => {
      if (auth.currentUser) load(auth.currentUser, true)
    }
    window.addEventListener('online', refresh)

    return () => {
      cancelled = true
      window.removeEventListener('online', refresh)
      unsubscribe()
    }
  }, [])

  const value = {
    user,
    profile,
    shop,
    shopId: profile?.shopId || null,
    role: profile?.role || null,
    isAdmin,
    loading,
    loadError,
    login: (email, password) =>
      signInWithEmailAndPassword(auth, email.trim(), password),
    logout: () => {
      if (auth.currentUser) clearCache(auth.currentUser.uid)
      return signOut(auth)
    },
    resetPassword: (email) => sendPasswordResetEmail(auth, email.trim()),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}