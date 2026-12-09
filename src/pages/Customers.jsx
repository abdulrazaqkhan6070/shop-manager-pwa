import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Search, Users, Phone, MapPin, Pencil, Trash2, Loader2, BookOpen } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import CustomerForm from '../components/CustomerForm.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import {
  subscribeCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  phoneDigits,
} from '../lib/customers.js'
import { formatPKR } from '../lib/format.js'

const hasHistory = (c) =>
  (c.totalPurchases || 0) > 0 || (c.totalPaid || 0) > 0 || (c.balance || 0) !== 0

export default function Customers() {
  const { shopId, user } = useAuth()
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [owingOnly, setOwingOnly] = useState(false)

  // modal: null | { customer }  (customer = null means add new)
  const [modal, setModal] = useState(null)

  useEffect(() => {
    const unsubscribe = subscribeCustomers(
      shopId,
      (list) => {
        setCustomers(list)
        setLoading(false)
        setLoadError('')
      },
      (err) => {
        console.error(err)
        setLoading(false)
        setLoadError('Could not load customers. Check your internet connection.')
      }
    )
    return unsubscribe
  }, [shopId])

  const stats = useMemo(() => {
    let owed = 0
    let owing = 0
    for (const c of customers) {
      if ((c.balance || 0) > 0) {
        owed += c.balance
        owing += 1
      }
    }
    return { count: customers.length, owing, owed }
  }, [customers])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qDigits = phoneDigits(q)
    return customers.filter((c) => {
      if (owingOnly && !((c.balance || 0) > 0)) return false
      if (!q) return true
      if ((c.name || '').toLowerCase().includes(q)) return true
      return qDigits.length > 0 && phoneDigits(c.phone).includes(qDigits)
    })
  }, [customers, search, owingOnly])

  function reportError(err) {
    console.error(err)
    setNotice(
      err?.code === 'permission-denied'
        ? 'Not allowed. Your shop may be paused.'
        : 'Could not save the change. Please try again.'
    )
  }

  // Returns an error text if another customer already has this phone number.
  function duplicatePhoneError(data, editingId) {
    const digits = phoneDigits(data.phone)
    const other = customers.find((c) => c.id !== editingId && phoneDigits(c.phone) === digits)
    return other ? `This phone number already belongs to ${other.name}.` : ''
  }

  function handleSave(data) {
    const editing = modal?.customer
    const dup = duplicatePhoneError(data, editing?.id)
    if (dup) {
      window.alert(dup)
      return // keep the form open so the number can be corrected
    }
    setModal(null)
    setNotice('')
    const job = editing
      ? updateCustomer(shopId, editing.id, data)
      : createCustomer(shopId, data, user.uid)
    job.catch(reportError)
  }

  function handleDelete(c) {
    if (hasHistory(c)) {
      window.alert('This customer has sales or payments on record, so they cannot be deleted. Their history must be kept.')
      return
    }
    if (!window.confirm(`Delete "${c.name}"? This cannot be undone.`)) return
    setNotice('')
    deleteCustomer(shopId, c.id).catch(reportError)
  }

  return (
    <>
      <PageHeader
        title="Customers"
        subtitle="Your customers and what they owe"
        action={
          <button className="btn-sun" onClick={() => setModal({ customer: null })}>
            <Plus size={20} /> Add customer
          </button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Customers" value={stats.count} />
        <StatCard label="Owing money" value={stats.owing} tone={stats.owing > 0 ? 'warn' : 'default'} />
        <StatCard label="Total owed" value={formatPKR(stats.owed)} tone={stats.owed > 0 ? 'bad' : 'default'} />
      </div>

      <div className="mt-4 space-y-3">
        <div className="relative">
          <Search size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or phone number"
            className="min-h-[48px] w-full rounded-lg border border-line bg-white pl-10 pr-3 text-base"
          />
        </div>
        <label className="flex min-h-[48px] cursor-pointer items-center gap-2 text-base">
          <input
            type="checkbox"
            checked={owingOnly}
            onChange={(e) => setOwingOnly(e.target.checked)}
            className="h-5 w-5"
          />
          Only customers who owe money
        </label>
      </div>

      {notice && <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{notice}</p>}
      {loadError && <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{loadError}</p>}

      <div className="mt-4">
        {loading ? (
          <div className="flex justify-center py-10"><Loader2 size={28} className="animate-spin text-ink-soft" /></div>
        ) : customers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No customers yet"
            text="Add your first customer. You can also sell to a walk-in customer without adding anyone."
            action={
              <button className="btn-sun" onClick={() => setModal({ customer: null })}>
                <Plus size={20} /> Add customer
              </button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState title="No matching customers" text="Try a different name or number." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visible.map((c) => {
              const owes = (c.balance || 0) > 0
              return (
                <div key={c.id} className="card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold">{c.name}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-soft">
                        <Phone size={14} /> {c.phone}
                      </p>
                      {c.address && (
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-ink-soft">
                          <MapPin size={14} className="shrink-0" /> <span className="truncate">{c.address}</span>
                        </p>
                      )}
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${owes ? 'bg-bad-light text-bad' : 'bg-ok-light text-ok'}`}>
                      {owes ? `Owes ${formatPKR(c.balance)}` : 'No balance'}
                    </span>
                  </div>

                  <div className="mt-3 flex gap-6 text-sm">
                    <div>
                      <p className="text-ink-faint">Total purchases</p>
                      <p className="font-semibold">{formatPKR(c.totalPurchases)}</p>
                    </div>
                    <div>
                      <p className="text-ink-faint">Total paid</p>
                      <p className="font-semibold">{formatPKR(c.totalPaid)}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Link to={`/customers/${c.id}`} className="btn-ghost flex-1">
                      <BookOpen size={18} /> Ledger
                    </Link>
                    <button
                      className="btn-ghost w-12 !px-0"
                      aria-label={`Edit ${c.name}`}
                      onClick={() => setModal({ customer: c })}
                    >
                      <Pencil size={18} />
                    </button>
                    <button
                      className="btn-ghost w-12 !px-0 text-bad"
                      aria-label={`Delete ${c.name}`}
                      onClick={() => handleDelete(c)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {modal && (
        <CustomerForm customer={modal.customer} onSave={handleSave} onClose={() => setModal(null)} />
      )}
    </>
  )
}