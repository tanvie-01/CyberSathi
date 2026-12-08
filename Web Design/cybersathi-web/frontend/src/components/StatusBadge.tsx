import { useTranslation } from 'react-i18next'
import { CircleDashed, CircleDot, FlaskConical, TriangleAlert, Unplug, type LucideIcon } from 'lucide-react'

export type StatusVariant = 'demo' | 'live' | 'unavailable' | 'agent-disconnected' | 'not-implemented'
const status: Record<StatusVariant, [LucideIcon, string]> = {
  demo: [FlaskConical, 'status.demo'], live: [CircleDot, 'status.live'], unavailable: [TriangleAlert, 'status.unavailable'],
  'agent-disconnected': [Unplug, 'status.agentDisconnected'], 'not-implemented': [CircleDashed, 'status.notImplemented'],
}

export function StatusBadge({ variant }: { variant: StatusVariant }) {
  const { t } = useTranslation()
  const [Icon, key] = status[variant]
  return <span className={`status status--${variant}`}><Icon size={14} strokeWidth={2.2} aria-hidden="true" /><span>{t(key)}</span></span>
}
