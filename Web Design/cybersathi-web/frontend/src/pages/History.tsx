import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { InfoNote } from '../components/InfoNote'

type HistoryEvent = { timestamp: string; rule_id: string; reason: string }
type RansomEvent = { id: number; timestamp: string; affected_files: number; window_seconds: number }
export function History() {
  const { t, i18n } = useTranslation()
  const [events, setEvents] = useState<HistoryEvent[]>([])
  const [ransomEvents, setRansomEvents] = useState<RansomEvent[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [ransomStatus, setRansomStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const refresh = useCallback(async () => {
    setStatus('loading')
    setRansomStatus('loading')
    await Promise.all([
      (async () => { try { const r = await fetch('/api/waf/events'); if (!r.ok) throw new Error(); const data: { events: HistoryEvent[] } = await r.json(); setEvents(data.events); setStatus('ready') } catch { setStatus('unavailable') } })(),
      (async () => { try { const r = await fetch('/api/ransomware/events'); if (!r.ok) throw new Error(); const data: { events: RansomEvent[] } = await r.json(); setRansomEvents(data.events); setRansomStatus('ready') } catch { setRansomStatus('unavailable') } })(),
    ])
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  return <div className="password-page">
    <header className="page-heading"><p className="eyebrow">{t('historyPage.eyebrow')}</p><div className="heading-with-info"><h1>{t('historyPage.title')}</h1><InfoNote>{t('historyPage.description')}</InfoNote></div></header>
    <section className="password-card glass-card">
      <div className="section-heading"><h2>{t('historyPage.events')}</h2><button type="button" onClick={() => void refresh()}><RefreshCw size={16} aria-hidden="true" />{t('historyPage.refresh')}</button></div>
      {status === 'loading' && <p role="status">{t('historyPage.loading')}</p>}
      {status === 'unavailable' && <p role="status">{t('historyPage.unavailable')}</p>}
      {status === 'ready' && events.length === 0 && <p>{t('historyPage.empty')}</p>}
      {status === 'ready' && events.length > 0 && <ul className="waf-event-list">{events.map((event, index) => <li key={`${event.timestamp}-${event.rule_id}-${index}`}><strong>{event.rule_id}</strong><span>{t(`wafPage.rules.${event.rule_id}`, { defaultValue: event.reason })}</span><time dateTime={event.timestamp}>{new Date(event.timestamp).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}</time></li>)}</ul>}
      <Link className="text-link" to="/security-events">{t('historyPage.wafLink')}</Link>
      <h2 className="history-section-title">{t('ransomHistory.title')}</h2>
      {ransomStatus === 'loading' && <p role="status">{t('historyPage.loading')}</p>}
      {ransomStatus === 'unavailable' && <p role="status">{t('ransomHistory.unavailable')}</p>}
      {ransomStatus === 'ready' && ransomEvents.length === 0 && <p>{t('ransomHistory.empty')}</p>}
      {ransomStatus === 'ready' && ransomEvents.length > 0 && <ul className="waf-event-list">{ransomEvents.map(event => <li key={event.id}><strong>{t('ransomHistory.alert')}</strong><span>{t('ransomHistory.detail', { count: event.affected_files, seconds: event.window_seconds })}</span><time dateTime={event.timestamp}>{new Date(event.timestamp).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}</time></li>)}</ul>}
      <p className="waf-note">{t('ransomHistory.limit')}</p>
    </section>
  </div>
}
