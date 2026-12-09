import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import { formatPKR, formatDateTime, formatDate } from '../lib/format.js'

// Receipt / invoice. Opens over the page; "Print" prints only the receipt.
export default function Receipt({ sale, shopName, onClose }) {
  const when = sale.createdAt?.toDate ? sale.createdAt.toDate() : new Date()
  const itemLines = sale.items || []

  return createPortal(
    <div className="receipt-overlay fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/50 p-3 md:p-6">
      <style>{`
        @media print {
          #root { display: none !important; }
          .no-print { display: none !important; }
          .receipt-overlay { position: static !important; background: none !important; padding: 0 !important; overflow: visible !important; display: block !important; }
          .receipt-sheet { box-shadow: none !important; border: none !important; max-width: 100% !important; margin: 0 !important; }
          @page { margin: 10mm; }
        }
      `}</style>

      <div className="w-full max-w-md">
        <div className="no-print mb-3 flex gap-3">
          <button onClick={() => window.print()} className="btn-sun flex-1">
            <Printer size={20} /> Print receipt
          </button>
          <button onClick={onClose} className="btn-ghost flex-1 bg-white">
            <X size={20} /> Close
          </button>
        </div>

        <div className="receipt-sheet rounded-xl bg-white p-5 text-ink shadow-lg">
          <div className="text-center">
            <h2 className="text-xl font-bold">{shopName}</h2>
            <p className="text-sm text-ink-soft">Sales Receipt</p>
          </div>

          <div className="mt-4 flex justify-between text-sm">
            <div>
              <p className="text-ink-faint">Invoice</p>
              <p className="font-semibold">{sale.invoiceNo}</p>
            </div>
            <div className="text-right">
              <p className="text-ink-faint">Date</p>
              <p className="font-semibold">{formatDateTime(when)}</p>
            </div>
          </div>

          <div className="mt-3 text-sm">
            <p className="text-ink-faint">Customer</p>
            <p className="font-semibold">{sale.customerName}</p>
            {sale.customerPhone && <p className="text-ink-soft">{sale.customerPhone}</p>}
          </div>

          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-ink-faint">
                <th className="pb-1 font-medium">Item</th>
                <th className="pb-1 text-right font-medium">Qty</th>
                <th className="pb-1 text-right font-medium">Price</th>
                <th className="pb-1 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {itemLines.map((i, idx) => (
                <tr key={idx} className="border-b border-line align-top">
                  <td className="py-1.5 pr-2">
                    {i.name}
                    {(i.brand || i.model) && (
                      <span className="block text-xs text-ink-faint">
                        {[i.brand, i.model].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 text-right">{i.quantity}</td>
                  <td className="py-1.5 text-right">{formatPKR(i.unitPrice)}</td>
                  <td className="py-1.5 text-right">{formatPKR(i.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-ink-soft">Subtotal</span>
              <span>{formatPKR(sale.subtotal)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between">
                <span className="text-ink-soft">Discount</span>
                <span>- {formatPKR(sale.discount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-line pt-1 text-base font-bold">
              <span>Total</span>
              <span>{formatPKR(sale.total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-soft">Received ({sale.paymentMethod})</span>
              <span>{formatPKR(sale.amountReceived)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>{sale.balance > 0 ? 'Balance due' : 'Balance'}</span>
              <span>{formatPKR(sale.balance)}</span>
            </div>
            {sale.balance > 0 && sale.dueDate && (
              <p className="text-right text-xs text-ink-soft">
                Due date: {formatDate(sale.dueDate)}
              </p>
            )}
          </div>

          {sale.note && <p className="mt-3 text-sm text-ink-soft">Note: {sale.note}</p>}

          <p className="mt-5 text-center text-sm text-ink-soft">Thank you for your purchase!</p>
        </div>
      </div>
    </div>,
    document.body
  )
}