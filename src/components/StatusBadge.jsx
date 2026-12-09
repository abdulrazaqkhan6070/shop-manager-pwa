import { Link } from 'react-router-dom'
import { Wifi, WifiOff, CloudUpload, AlertTriangle, Loader2 } from 'lucide-react'
import { useSync } from '../context/SyncContext.jsx'

const base = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap'

// Shows: Online / Offline, how many sales are waiting to sync, and problems.
export default function StatusBadge() {
  const { online, pendingCount, attentionCount, syncing } = useSync()

  if (attentionCount > 0) {
    return (
      <Link to="/sales" className={`${base} bg-bad-light text-bad`}>
        <AlertTriangle size={16} /> {attentionCount} need attention
      </Link>
    )
  }

  if (!online) {
    const label = pendingCount > 0 ? `Offline · ${pendingCount} waiting` : 'Offline'
    return pendingCount > 0 ? (
      <Link to="/sales" className={`${base} bg-bad-light text-bad`}>
        <WifiOff size={16} /> {label}
      </Link>
    ) : (
      <span className={`${base} bg-bad-light text-bad`}>
        <WifiOff size={16} /> {label}
      </span>
    )
  }

  if (pendingCount > 0) {
    return (
      <Link to="/sales" className={`${base} bg-warn-light text-warn`}>
        {syncing ? <Loader2 size={16} className="animate-spin" /> : <CloudUpload size={16} />}
        {syncing ? 'Syncing...' : `${pendingCount} waiting`}
      </Link>
    )
  }

  return (
    <span className={`${base} bg-ok-light text-ok`}>
      <Wifi size={16} /> Online
    </span>
  )
}