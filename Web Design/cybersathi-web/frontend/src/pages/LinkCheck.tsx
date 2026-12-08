import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, CircleHelp, FlaskConical, LockKeyhole } from 'lucide-react'
import { InfoNote } from '../components/InfoNote'

export function LinkCheck() {
  const { t } = useTranslation()
  const location = useLocation()
  const [url, setUrl] = useState<string>((location.state as { url?: string } | null)?.url || '')
  const [result, setResult] = useState('')
  const [details, setDetails] = useState<{ host: string; signals: string[] } | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setResult(''); setDetails(null)
    try {
      const response = await fetch('/api/link-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })
      if (!response.ok) { setResult(response.status === 422 ? 'invalid' : 'unavailable'); return }
      const data: { result: string; host: string; signals: string[] } = await response.json()
      setDetails({ host: data.host, signals: data.signals })
      setResult(data.result === 'suspicious' ? 'suspicious' : data.result === 'no_strong_signal' ? 'noSignal' : 'unavailable')
    } catch { setResult('unavailable') } finally { setBusy(false) }
  }
  return <div className="password-page">
    <header className="page-heading"><p className="eyebrow">{t('linkCheck.eyebrow')}</p><div className="heading-with-info"><h1>{t('linkCheck.title')}</h1><InfoNote>{t('linkCheck.description')}</InfoNote></div></header>
    <section className="password-card glass-card">
      <form onSubmit={submit}>
        <label htmlFor="link-url">{t('linkCheck.label')}</label>
        <div className="password-field"><input id="link-url" type="url" required maxLength={8192} value={url} onChange={e => { setUrl(e.target.value); setResult(''); setDetails(null) }} placeholder="https://example.com" /><button type="submit" disabled={busy}>{t(busy ? 'linkCheck.checking' : 'linkCheck.action')}</button></div>
      </form>
      {result && <div role="status" className={`link-result link-result--${result}`}>
        <span className="link-result-icon" aria-hidden="true">{result === 'suspicious' ? <AlertTriangle size={25} /> : <CircleHelp size={25} />}</span>
        <div><span className="link-result-kicker">{t('linkResult.label')}</span><strong>{t(`linkResult.${result}`)}</strong><p>{t('linkResult.caution')}</p></div>
      </div>}
      {details && <div className="link-signals"><p><strong>{t('linkSignals.host')}:</strong> <bdi>{details.host}</bdi></p><p>{t('linkSignals.title')}</p>{details.signals.length ? <ul>{details.signals.map(signal => <li key={signal}>{t(`linkSignals.${signal}`)}</li>)}</ul> : <p>{t('linkSignals.none')}</p>}<small>{t('linkSignals.note')}</small></div>}
      <div className="link-check-notes">
        <span><FlaskConical size={16} aria-hidden="true" />{t('linkResult.experimental')}</span>
        <span><LockKeyhole size={16} aria-hidden="true" />{t('linkResult.privacy')}</span>
      </div>
    </section>
  </div>
}
