import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Store, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'

const ERROR_TEXT = {
  'auth/invalid-credential': 'Email or password is not correct.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/user-disabled': 'This account has been disabled. Please contact support.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'No internet connection. Please connect and try again.',
}

export default function Login() {
  const { user, login, resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await login(email, password)
    } catch (err) {
      setError(ERROR_TEXT[err.code] || 'Could not sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function handleReset() {
    setError('')
    setMessage('')
    if (!email.trim()) {
      setError('Type your email above first, then tap "Forgot password".')
      return
    }
    try {
      await resetPassword(email)
    } catch (err) {
      if (err.code === 'auth/network-request-failed') {
        setError(ERROR_TEXT[err.code])
        return
      }
      // For privacy we show the same message whether or not the email exists.
    }
    setMessage('If this email has an account, a password reset link has been sent. Check your inbox and spam folder.')
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-sun text-ink">
                        <Store size={32} strokeWidth={2.2} />
          </span>
          <h1 className="text-2xl font-bold">Shop Manager</h1>
          <p className="mt-1 text-ink-soft">Sign in to your shop</p>
        </div>

        <form onSubmit={handleSubmit} className="card space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[48px] w-full rounded-lg border border-line px-3 text-base"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-[48px] w-full rounded-lg border border-line px-3 text-base"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-bad-light p-3 text-sm text-bad">{error}</p>
          )}
          {message && (
            <p className="rounded-lg bg-ok-light p-3 text-sm text-ok">{message}</p>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-60">
            {busy ? <Loader2 size={20} className="animate-spin" /> : null}
            {busy ? 'Signing in...' : 'Sign in'}
          </button>

          <button type="button" onClick={handleReset} className="w-full min-h-[44px] text-sm font-medium text-ink-soft underline">
            Forgot password?
          </button>
        </form>
      </div>
    </div>
  )
}