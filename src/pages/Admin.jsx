import { useEffect, useState } from 'react'
import { initializeApp, getApps } from 'firebase/app'
import {
  getAuth,
  createUserWithEmailAndPassword,
  deleteUser,
  signOut as signOutAuth,
} from 'firebase/auth'
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { Loader2, LogOut, Store } from 'lucide-react'
import { db, firebaseConfig } from '../lib/firebase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { formatDate } from '../lib/format.js'

// A second, separate Firebase connection used ONLY to create owner logins,
// so creating a new account does not sign you (the admin) out.
function getSecondaryAuth() {
  const existing = getApps().find((a) => a.name === 'secondary')
  return getAuth(existing || initializeApp(firebaseConfig, 'secondary'))
}

const AUTH_ERRORS = {
  'auth/email-already-in-use': 'This email already has a login. Use a different email.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/weak-password': 'Password is too weak. Use at least 8 characters.',
  'auth/network-request-failed': 'No internet connection.',
}

export default function Admin() {
  const { user, logout } = useAuth()
  const [shops, setShops] = useState([])
  const [loadingShops, setLoadingShops] = useState(true)
  const [listError, setListError] = useState('')

  const [shopName, setShopName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)

  async function loadShops() {
    setLoadingShops(true)
    setListError('')
    try {
      const snap = await getDocs(query(collection(db, 'shops'), orderBy('createdAt', 'desc')))
      setShops(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    } catch (err) {
      console.error(err)
      setListError('Could not load shops. Check your internet and that the security rules are published.')
    } finally {
      setLoadingShops(false)
    }
  }

  useEffect(() => {
    loadShops()
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    setError('')
    setCreated(null)

    const name = shopName.trim()
    const mail = email.trim().toLowerCase()
    if (name.length < 2) return setError('Enter the shop name.')
    if (password.length < 8) return setError('Password must be at least 8 characters.')

    setBusy(true)
    const secondaryAuth = getSecondaryAuth()
    let newUser = null
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, mail, password)
      newUser = cred.user

      const shopRef = doc(collection(db, 'shops')) // unique shopId
      const batch = writeBatch(db)
      batch.set(shopRef, {
        name,
        ownerUid: newUser.uid,
        ownerEmail: mail,
        status: 'active',
        createdAt: serverTimestamp(),
      })
      batch.set(doc(db, 'users', newUser.uid), {
        shopId: shopRef.id,
        role: 'owner',
        email: mail,
        createdAt: serverTimestamp(),
      })
      await batch.commit()

      await signOutAuth(secondaryAuth)
      setCreated({ name, email: mail, password })
      setShopName('')
      setEmail('')
      setPassword('')
      loadShops()
    } catch (err) {
      console.error(err)
      // Undo: remove the login if the shop records could not be saved.
      if (newUser) {
        try { await deleteUser(newUser) } catch (e2) { console.error(e2) }
      }
      try { await signOutAuth(secondaryAuth) } catch (e3) { /* ignore */ }

      if (err.code === 'permission-denied') {
        setError('Permission denied. Check that your admin record exists and the security rules are published.')
      } else {
        setError(AUTH_ERRORS[err.code] || 'Could not create the shop. Please try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function toggleStatus(shop) {
    const next = shop.status === 'active' ? 'suspended' : 'active'
    if (next === 'suspended' && !window.confirm(`Pause "${shop.name}"? Its users will be blocked until you reactivate it.`)) return
    try {
      await updateDoc(doc(db, 'shops', shop.id), { status: next })
      setShops((list) => list.map((s) => (s.id === shop.id ? { ...s, status: next } : s)))
    } catch (err) {
      console.error(err)
      alert('Could not change the status. Please try again.')
    }
  }

  return (
    <div className="min-h-full bg-canvas">
      <header className="flex items-center justify-between border-b border-line bg-white px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sun text-ink">
            <Store size={22} />
          </span>
          <div>
            <p className="font-bold leading-tight">Platform admin</p>
            <p className="text-xs text-ink-faint">{user?.email}</p>
          </div>
        </div>
        <button onClick={logout} className="btn-ghost min-h-[44px]">
          <LogOut size={18} /> Sign out
        </button>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 p-4 pb-10">
        <section className="card">
          <h2 className="text-lg font-semibold">Add a new shop</h2>
          <form onSubmit={handleCreate} className="mt-3 space-y-3">
            <div>
              <label htmlFor="shopName" className="mb-1 block text-sm font-medium">Shop name</label>
              <input id="shopName" required value={shopName} onChange={(e) => setShopName(e.target.value)}
                className="min-h-[48px] w-full rounded-lg border border-line px-3 text-base" />
            </div>
            <div>
              <label htmlFor="ownerEmail" className="mb-1 block text-sm font-medium">Owner email (used to sign in)</label>
              <input id="ownerEmail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                className="min-h-[48px] w-full rounded-lg border border-line px-3 text-base" />
            </div>
            <div>
              <label htmlFor="ownerPass" className="mb-1 block text-sm font-medium">Temporary password (at least 8 characters)</label>
              <input id="ownerPass" type="text" required value={password} onChange={(e) => setPassword(e.target.value)}
                className="min-h-[48px] w-full rounded-lg border border-line px-3 text-base" />
            </div>

            {error && <p role="alert" className="rounded-lg bg-bad-light p-3 text-sm text-bad">{error}</p>}

            <button type="submit" disabled={busy} className="btn-sun w-full disabled:opacity-60">
              {busy && <Loader2 size={20} className="animate-spin" />}
              {busy ? 'Creating...' : 'Create shop'}
            </button>
          </form>

          {created && (
            <div className="mt-4 rounded-lg bg-ok-light p-3 text-sm text-ok">
              <p className="font-semibold">Shop created: {created.name}</p>
              <p className="mt-1">Give the owner these sign-in details. They can change the password with "Forgot password?" on the login page.</p>
              <p className="mt-1">Email: <b>{created.email}</b></p>
              <p>Password: <b>{created.password}</b></p>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-lg font-semibold">All shops ({shops.length})</h2>
          {loadingShops && <Loader2 size={24} className="animate-spin text-ink-soft" />}
          {listError && <p className="rounded-lg bg-bad-light p-3 text-sm text-bad">{listError}</p>}
          {!loadingShops && !listError && shops.length === 0 && (
            <p className="card text-ink-soft">No shops yet.</p>
          )}
          <div className="space-y-2">
            {shops.map((s) => (
              <div key={s.id} className="card flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{s.name}</p>
                  <p className="truncate text-sm text-ink-soft">{s.ownerEmail}</p>
                  <p className="text-xs text-ink-faint">
                    {s.createdAt?.toDate ? formatDate(s.createdAt.toDate()) : ''} · ID: {s.id}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${s.status === 'active' ? 'bg-ok-light text-ok' : 'bg-bad-light text-bad'}`}>
                    {s.status === 'active' ? 'Active' : 'Paused'}
                  </span>
                  <button onClick={() => toggleStatus(s)} className="min-h-[40px] text-sm font-medium text-ink-soft underline">
                    {s.status === 'active' ? 'Pause' : 'Reactivate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}