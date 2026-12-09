
import { NavLink, Outlet } from 'react-router-dom'
import { Store, LogOut } from 'lucide-react'
import { NAV_ITEMS } from './nav.js'
import StatusBadge from './StatusBadge.jsx'
import { useAuth } from '../context/AuthContext.jsx'

function Brand({ subtitle }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sun text-ink shadow-md">
        <Store size={25} strokeWidth={2.2} />
      </span>
      <div className="min-w-0">
        <p className="text-lg font-extrabold tracking-tight text-white">
          Shop Manager
        </p>
        {subtitle && (
          <p className="max-w-[10rem] truncate text-xs text-white/60">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  )
}

export default function Layout() {
  const { shop, logout } = useAuth()
  const mobileItems = NAV_ITEMS.filter((i) => i.mobile)

  return (
    <div className="flex h-full bg-canvas">

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-ink px-4 py-6 shadow-xl md:flex">

        <div className="px-2">
          <Brand subtitle={shop?.name} />
        </div>

        <div className="mb-3 mt-10 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">
          Main Menu
        </div>

        <nav className="flex flex-col gap-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `group flex min-h-[48px] items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-all duration-200 ${
                  isActive
                    ? 'bg-sun text-ink shadow-md'
                    : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={20}
                    strokeWidth={isActive ? 2.5 : 2}
                  />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs font-semibold text-white/80">
            Shop Manager
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/45">
            Manage your business with confidence.
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">

        {/* Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white/95 px-4 py-3 shadow-sm backdrop-blur-md pt-[max(0.75rem,env(safe-area-inset-top))] md:px-7">

          <div className="md:hidden">
            <Brand subtitle={shop?.name} />
          </div>

          <div className="hidden md:block">
            <p className="text-xs font-medium text-ink-faint">
              Welcome to your workspace
            </p>
            <p className="text-sm font-bold text-ink">
              {shop?.name || 'Shop Dashboard'}
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <StatusBadge />

            <div className="h-7 w-px bg-line" />

            <button
              onClick={logout}
              aria-label="Sign out"
              className="flex min-h-[42px] items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-ink-soft transition hover:border-red-200 hover:bg-red-50 hover:text-bad"
            >
              <LogOut size={18} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        {/* Page Area */}
        <main className="flex-1 overflow-y-auto p-4 pb-24 md:p-7 md:pb-7">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(18,48,59,0.06)] backdrop-blur-md md:hidden">
          {mobileItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex min-h-[64px] flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                  isActive ? 'text-ink' : 'text-ink-faint'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-8 w-12 items-center justify-center rounded-xl transition ${
                      isActive ? 'bg-sun-light text-ink' : ''
                    }`}
                  >
                    <Icon size={21} strokeWidth={isActive ? 2.5 : 2} />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
