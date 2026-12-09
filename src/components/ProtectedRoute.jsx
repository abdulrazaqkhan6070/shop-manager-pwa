import { Navigate, Outlet } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'

function Screen({ title, text, children }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-canvas p-4">
      <div className="card w-full max-w-sm text-center">
        <h1 className="text-xl font-bold">{title}</h1>
        {text && <p className="mt-2 text-ink-soft">{text}</p>}
        <div className="mt-4 flex flex-col gap-2">{children}</div>
      </div>
    </div>
  )
}

export default function ProtectedRoute({ adminOnly = false }) {
  const { user, profile, shop, isAdmin, loading, loadError, logout } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-full items-center justify-center bg-canvas">
        <Loader2 size={32} className="animate-spin text-ink-soft" />
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (loadError) {
    return (
      <Screen title="Connection problem" text={loadError}>
        <button className="btn-primary" onClick={() => window.location.reload()}>Try again</button>
        <button className="btn-ghost" onClick={logout}>Sign out</button>
      </Screen>
    )
  }

  // Developer-only pages (shop onboarding)
  if (adminOnly) {
    if (!isAdmin) return <Navigate to="/" replace />
    return <Outlet />
  }

  // Normal shop pages
  if (!profile?.shopId || !shop) {
    // You (the developer) have no shop of your own: send you to the admin page.
    if (isAdmin) return <Navigate to="/admin" replace />
    return (
      <Screen
        title="Account not set up"
        text="Your login is not linked to a shop yet. Please contact support."
      >
        <button className="btn-ghost" onClick={logout}>Sign out</button>
      </Screen>
    )
  }

  if (shop.status !== 'active') {
    return (
      <Screen
        title="Shop is not active"
        text="Access to this shop has been paused. Please contact support."
      >
        <button className="btn-ghost" onClick={logout}>Sign out</button>
      </Screen>
    )
  }

  return <Outlet />
}