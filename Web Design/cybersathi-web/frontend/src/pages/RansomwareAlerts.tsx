import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, FolderOpen } from 'lucide-react'
import { InfoNote } from '../components/InfoNote'
import { Link } from 'react-router-dom'

type MonitorStatus = {
  status: string
  folder?: string
  affected_files?: number
  window_seconds?: number
  created_count?: number
  modified_count?: number
  deleted_count?: number
  extension_changes?: number
  reasons?: string[]
  history_error?: boolean
}
type RansomEvent = { id: number; timestamp: string; affected_files: number; window_seconds: number }

export function RansomwareAlerts() {
  const { t } = useTranslation()
  const [state, setState] = useState<MonitorStatus>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [latest, setLatest] = useState<RansomEvent | null>(null)
  const [historyUnavailable, setHistoryUnavailable] = useState(false)
  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/ransomware/status')
      if (!response.ok) throw new Error()
      setState(await response.json())
    } catch { setState({ status: 'unavailable' }) }
    try {
      const response = await fetch('/api/ransomware/events')
      if (!response.ok) throw new Error()
      const data: { events: RansomEvent[] } = await response.json()
      setLatest(data.events[0] ?? null); setHistoryUnavailable(false)
    } catch { setHistoryUnavailable(true) }
  }, [])
  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(), 3000); return () => window.clearInterval(timer) }, [refresh])
  async function change(action: 'start' | 'stop') {
    setBusy(true)
    try {
      const response = await fetch(`/api/ransomware/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      if (!response.ok) throw new Error()
      setState(await response.json())
    } catch { setState({ status: 'unavailable' }) } finally { setBusy(false) }
  }
  const active = state.status === 'monitoring' || state.status === 'possible_ransomware_behavior'
  const activity = Math.max(0, state.affected_files ?? 0)
  const limit = 8
  const hasBreakdown = typeof state.created_count === 'number'
  const reasons = state.reasons ?? []
  return <div className="password-page">
    <header className="page-heading"><p className="eyebrow">{t('ransomPage.eyebrow')}</p><div className="heading-with-info"><h1>{t('ransomPage.title')}</h1><InfoNote>{t('ransomPage.description')}</InfoNote></div></header>
    <section className="password-card glass-card">
      <div className={`link-result ${state.status === 'possible_ransomware_behavior' ? 'link-result--suspicious' : ''}`} role="status"><span className="link-result-icon"><AlertTriangle size={24} aria-hidden="true" /></span><div><span className="link-result-kicker">{t('ransomPage.statusLabel')}</span><strong>{t(`ransomPage.states.${state.status}`, { defaultValue: t('ransomPage.states.unavailable') })}</strong>{active && <p>{t('ransomPage.count', { count: state.affected_files, seconds: state.window_seconds })}</p>}</div></div>
      {active && <div className="ransom-live">
        <div className="ransom-live-heading"><span className="ransom-live-label"><span className="ransom-pulse" aria-hidden="true" />{t('ransomLive.active')}</span><span>{t('ransomLive.window', { seconds: state.window_seconds ?? 20 })}</span></div>
        <div className="ransom-meter-header"><strong>{t('ransomLive.activity')}</strong><span>{t('ransomLive.threshold', { count: activity, limit })}</span></div>
        <div className={`ransom-meter ${activity >= limit ? 'ransom-meter--alert' : ''}`} role="meter" aria-label={t('ransomLive.activity')} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(activity, limit)} aria-valuetext={t('ransomLive.threshold', { count: activity, limit })}><span style={{ width: `${Math.min(activity / limit, 1) * 100}%` }} /></div>
        {hasBreakdown && <p>{t('ransomLive.breakdown', { created: state.created_count ?? 0, modified: state.modified_count ?? 0, deleted: state.deleted_count ?? 0, extensions: state.extension_changes ?? 0 })}</p>}
        {reasons.length > 0 && <ul>{reasons.map(reason => <li key={reason}>{t(`ransomLive.reasons.${reason}`, { defaultValue: reason })}</li>)}</ul>}
        <p>{t('ransomLive.explanation')}</p>
      </div>}
      <div className="wifi-form"><button type="button" disabled={busy} onClick={() => void change(active ? 'stop' : 'start')}>{t(active ? 'ransomPage.stop' : 'ransomPage.start')}</button></div>
      {state.folder && <div className="link-signals"><p><FolderOpen size={16} aria-hidden="true" /> {t('ransomPage.folder')}</p><code>{state.folder}</code></div>}
      {state.history_error && <p role="alert">{t('ransomHistory.saveFailed')}</p>}
      {historyUnavailable ? <p role="status">{t('ransomHistory.unavailable')}</p> : latest && <div className="link-signals"><strong>{t('ransomHistory.latest')}</strong><p>{t('ransomHistory.detail', { count: latest.affected_files, seconds: latest.window_seconds })}</p><time dateTime={latest.timestamp}>{new Date(latest.timestamp).toLocaleString()}</time><br /><Link className="text-link" to="/alerts-history">{t('ransomHistory.view')}</Link></div>}
      <p className="waf-note">{t('ransomPage.limitation')}</p>
    </section>
  </div>
}
