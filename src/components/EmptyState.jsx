export default function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="card flex flex-col items-center py-10 text-center">
      {Icon && (
        <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-sun-light text-sun-dark">
          <Icon size={28} />
        </span>
      )}
      <h2 className="text-lg font-semibold">{title}</h2>
      {text && <p className="mt-1 max-w-sm text-ink-soft">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
