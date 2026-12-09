
export default function StatCard({ label, value, hint, tone = 'default' }) {
  const styles = {
    default: {
      value: 'text-ink',
      accent: 'bg-ink',
      dot: 'bg-ink',
    },
    bad: {
      value: 'text-bad',
      accent: 'bg-bad',
      dot: 'bg-bad',
    },
    warn: {
      value: 'text-warn',
      accent: 'bg-warn',
      dot: 'bg-warn',
    },
    ok: {
      value: 'text-ok',
      accent: 'bg-ok',
      dot: 'bg-ok',
    },
  }

  const style = styles[tone] || styles.default

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-md sm:p-5">

      <div className={`absolute inset-y-0 left-0 w-1 ${style.accent}`} />

      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
        <p className="text-xs font-semibold tracking-wide text-ink-soft sm:text-sm">
          {label}
        </p>
      </div>

      <p className={`mt-3 break-words text-xl font-extrabold tracking-tight sm:text-2xl ${style.value}`}>
        {value}
      </p>

      {hint && (
        <p className="mt-2 text-xs font-medium text-ink-faint sm:text-sm">
          {hint}
        </p>
      )}
    </div>
  )
}
