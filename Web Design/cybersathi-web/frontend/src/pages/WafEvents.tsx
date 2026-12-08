import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity, RefreshCw } from 'lucide-react'
import { InfoNote } from '../components/InfoNote'

type WafMode = 'detection-only' | 'blocking'
type WafEvent = { timestamp: string; rule_id: string; reason: string; status: string }

export function WafEvents() {
  const { t, i18n } = useTranslation()
  const [events, setEvents] = useState<WafEvent[]>([])
  const [mode, setMode] = useState<WafMode>('detection-only')
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [modeBusy, setModeBusy] = useState(false)
  const [modeError, setModeError] = useState(false)

  const refresh = useCallback(async () => {
    setState('loading')
    try {
      const response = await fetch('/api/waf/events')
      if (!response.ok) throw new Error('unavailable')
      const data: { mode?: WafMode; events: WafEvent[] } = await response.json()
      setEvents(data.events)
      if (data.mode === 'blocking' || data.mode === 'detection-only') {
        setMode(data.mode)
      }
      setModeError(false)
      setState('ready')
    } catch { setState('error') }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  async function switchMode(nextMode: WafMode) {
    setModeBusy(true)
    setModeError(false)
    try {
      const response = await fetch('/api/waf/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: nextMode }),
      })
      if (!response.ok) throw new Error('failed')
      const data: { mode: WafMode } = await response.json()
      setMode(data.mode)
    } catch {
      setModeError(true)
    } finally {
      setModeBusy(false)
    }
  }

  return <div className="password-page">
    <header className="page-heading"><p className="eyebrow">{t('wafPage.eyebrow')}</p><div className="heading-with-info"><h1>{t('wafPage.title')}</h1><InfoNote>{t('wafPage.description')}</InfoNote></div></header>
    <section className="password-card glass-card">
      <div className="settings-row">
        <div>
          <strong>{t('wafPage.modeLabel')}</strong>
        </div>
        <div className="segmented" role="group" aria-label={t('wafPage.modeLabel')}>
          {(['detection-only', 'blocking'] as const).map(value => (
            <button
              key={value}
              type="button"
              disabled={modeBusy || state !== 'ready'}
              aria-pressed={mode === value}
              className={mode === value ? 'selected' : ''}
              onClick={() => void switchMode(value)}
            >
              {t(`wafPage.modes.${value}`)}
            </button>
          ))}
        </div>
      </div>
      {modeError && <p role="alert" className="waf-note">{t('wafPage.modeUpdateFailed')}</p>}
      <div className="section-heading"><h2><Activity size={20} aria-hidden="true" /> {t('wafPage.events')}</h2><button type="button" onClick={() => void refresh()}><RefreshCw size={16} aria-hidden="true" /> {t('wafPage.refresh')}</button></div>
      {state === 'loading' && <p role="status">{t('wafPage.loading')}</p>}
      {state === 'error' && <p role="status">{t('wafPage.unavailable')}</p>}
      {state === 'ready' && events.length === 0 && <p>{t('wafPage.empty')}</p>}
      {state === 'ready' && events.length > 0 && <ul className="waf-event-list">{events.map((event, index) => <li key={`${event.timestamp}-${event.rule_id}-${index}`}><strong>{event.rule_id}</strong><span>{t(`wafPage.rules.${event.rule_id}`, { defaultValue: event.reason })}</span><span className={`status ${event.status === 'blocked' ? 'status--unavailable' : 'status--demo'}`}>{t(`wafPage.statuses.${event.status}`, { defaultValue: event.status })}</span><time dateTime={event.timestamp}>{new Date(event.timestamp).toLocaleString(i18n.language === 'bn' ? 'bn-BD' : 'en-US')}</time></li>)}</ul>}
      <p className="waf-note">{t(mode === 'blocking' ? 'wafPage.blockingNote' : 'wafPage.note')}</p>
    </section>
  </div>
}
