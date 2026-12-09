// All money is shown in PKR and all dates in Asia/Karachi time.
const TZ = 'Asia/Karachi'

export function formatPKR(amount) {
  const n = Number(amount) || 0
  return 'Rs. ' + n.toLocaleString('en-PK', { maximumFractionDigits: 0 })
}

export function formatDate(date) {
  return new Date(date).toLocaleDateString('en-GB', {
    timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric',
  })
}

export function formatDateTime(date) {
  return new Date(date).toLocaleString('en-GB', {
    timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  })
}

// "YYYY-MM-DD" for today in Karachi (used for daily reports later).
export function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}
