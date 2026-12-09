import { useEffect, useMemo, useState } from 'react'
import { Plus, Search, Package, PackagePlus, Pencil, Trash2, Loader2 } from 'lucide-react'
import PageHeader from '../components/PageHeader.jsx'
import StatCard from '../components/StatCard.jsx'
import EmptyState from '../components/EmptyState.jsx'
import ProductForm from '../components/ProductForm.jsx'
import RestockForm from '../components/RestockForm.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import {
  subscribeProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  restockProduct,
} from '../lib/products.js'
import { formatPKR } from '../lib/format.js'

function StockBadge({ product }) {
  if (product.quantity <= 0) {
    return <span className="rounded-full bg-bad-light px-3 py-1 text-xs font-semibold text-bad">Out of stock</span>
  }
  if (product.quantity <= product.lowStockThreshold) {
    return <span className="rounded-full bg-warn-light px-3 py-1 text-xs font-semibold text-warn">Low: {product.quantity} left</span>
  }
  return <span className="rounded-full bg-ok-light px-3 py-1 text-xs font-semibold text-ok">{product.quantity} in stock</span>
}

const sameCategory = (a, b) =>
  String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

export default function Products() {
  const { shopId, user } = useAuth()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [lowOnly, setLowOnly] = useState(false)

  // modal: null | { type: 'form', product } | { type: 'restock', product }
  const [modal, setModal] = useState(null)

  useEffect(() => {
    const unsubscribe = subscribeProducts(
      shopId,
      (list) => {
        setProducts(list)
        setLoading(false)
        setLoadError('')
      },
      (err) => {
        console.error(err)
        setLoading(false)
        setLoadError('Could not load products. Check your internet connection.')
      }
    )
    return unsubscribe
  }, [shopId])

  const isLow = (p) => p.quantity <= p.lowStockThreshold

  // The categories this shop actually uses (no repeats, ignoring capital letters).
  const shopCategories = useMemo(() => {
    const seen = new Map()
    for (const p of products) {
      const name = String(p.category || '').trim()
      if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name)
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b))
  }, [products])

  // If the chosen category no longer exists (for example its products were deleted), show everything.
  const activeCategory =
    category !== 'All' && !shopCategories.some((c) => sameCategory(c, category)) ? 'All' : category

  const stats = useMemo(() => {
    let value = 0
    let low = 0
    for (const p of products) {
      value += (p.quantity || 0) * (p.purchasePrice || 0)
      if (isLow(p)) low += 1
    }
    return { count: products.length, low, value }
  }, [products])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      if (activeCategory !== 'All' && !sameCategory(p.category, activeCategory)) return false
      if (lowOnly && !isLow(p)) return false
      if (!q) return true
      return [p.name, p.brand, p.model].some((v) => (v || '').toLowerCase().includes(q))
    })
  }, [products, search, activeCategory, lowOnly])

  // We close the form straight away and do not wait for the server, so the
  // app stays fast and works offline. If saving fails, a message appears.
  function reportError(err) {
    console.error(err)
    setNotice(
      err?.code === 'permission-denied'
        ? 'Not allowed. Your shop may be paused.'
        : 'Could not save the change. Please try again.'
    )
  }

  function handleSaveProduct(data) {
    const editing = modal?.product
    setModal(null)
    setNotice('')
    const job = editing
      ? updateProduct(shopId, editing.id, data)
      : createProduct(shopId, data, user.uid)
    job.catch(reportError)
  }

  function handleRestock(input) {
    const product = modal.product
    setModal(null)
    setNotice('')
    restockProduct(shopId, product, input, user.uid).catch(reportError)
  }

  function handleDelete(p) {
    const ok = window.confirm(
      `Delete "${p.name}"?\n\nPast purchase and stock records are kept. This cannot be undone.`
    )
    if (!ok) return
    setNotice('')
    deleteProduct(shopId, p.id).catch(reportError)
  }

  return (
    <>
      <PageHeader
        title="Products"
        subtitle="Your stock and prices"
        action={
          <button className="btn-sun" onClick={() => setModal({ type: 'form', product: null })}>
            <Plus size={20} /> Add product
          </button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Products" value={stats.count} />
        <StatCard label="Low stock" value={stats.low} tone={stats.low > 0 ? 'warn' : 'default'} />
        <StatCard label="Stock value (at cost)" value={formatPKR(stats.value)} />
      </div>

      <div className="mt-4 space-y-3">
        <div className="relative">
          <Search size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, brand or model"
            className="min-h-[48px] w-full rounded-lg border border-line bg-white pl-10 pr-3 text-base"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {shopCategories.length > 0 && (
            <select
              value={activeCategory}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[48px] rounded-lg border border-line bg-white px-3 text-base"
            >
              <option value="All">All categories</option>
              {shopCategories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
          <label className="flex min-h-[48px] cursor-pointer items-center gap-2 text-base">
            <input
              type="checkbox"
              checked={lowOnly}
              onChange={(e) => setLowOnly(e.target.checked)}
              className="h-5 w-5"
            />
            Low stock only
          </label>
        </div>
      </div>

      {notice && (
        <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{notice}</p>
      )}
      {loadError && (
        <p role="alert" className="mt-4 rounded-lg bg-bad-light p-3 text-sm text-bad">{loadError}</p>
      )}

      <div className="mt-4">
        {loading ? (
          <div className="flex justify-center py-10"><Loader2 size={28} className="animate-spin text-ink-soft" /></div>
        ) : products.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No products yet"
            text="Add your first product to start tracking stock."
            action={
              <button className="btn-sun" onClick={() => setModal({ type: 'form', product: null })}>
                <Plus size={20} /> Add product
              </button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState title="No matching products" text="Try a different search or filter." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visible.map((p) => (
              <div key={p.id} className="card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{p.name}</p>
                    <p className="truncate text-sm text-ink-soft">
                      {[p.brand, p.model].filter(Boolean).join(' · ') || p.category}
                    </p>
                    <p className="text-xs text-ink-faint">{p.category}</p>
                  </div>
                  <StockBadge product={p} />
                </div>

                <div className="mt-3 flex gap-6 text-sm">
                  <div>
                    <p className="text-ink-faint">Selling price</p>
                    <p className="font-semibold">{formatPKR(p.sellingPrice)}</p>
                  </div>
                  <div>
                    <p className="text-ink-faint">Purchase price</p>
                    <p className="font-semibold">{formatPKR(p.purchasePrice)}</p>
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <button className="btn-ghost flex-1" onClick={() => setModal({ type: 'restock', product: p })}>
                    <PackagePlus size={18} /> Add stock
                  </button>
                  <button
                    className="btn-ghost w-12 !px-0"
                    aria-label={`Edit ${p.name}`}
                    onClick={() => setModal({ type: 'form', product: p })}
                  >
                    <Pencil size={18} />
                  </button>
                  <button
                    className="btn-ghost w-12 !px-0 text-bad"
                    aria-label={`Delete ${p.name}`}
                    onClick={() => handleDelete(p)}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {modal?.type === 'form' && (
        <ProductForm
          product={modal.product}
          suggestions={shopCategories}
          onSave={handleSaveProduct}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === 'restock' && (
        <RestockForm product={modal.product} onSave={handleRestock} onClose={() => setModal(null)} />
      )}
    </>
  )
}