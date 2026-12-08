import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Activity, FileWarning, Wifi } from 'lucide-react'
import { InfoNote } from '../components/InfoNote'

type MonitorData = { status: string; ssid?: string | null; affected_files?: number }

export function Monitor() {
  const { t } = useTranslation()
  const [wifi, setWifi] = useState<MonitorData>({ status: 'loading' })
  const [files, setFiles] = useState<MonitorData>({ status: 'loading' })
  const [flowFile, setFlowFile] = useState<File | null>(null)
  const [analysis, setAnalysis] = useState<{ total: number; suspicious: number } | null>(null)
  const [flowError, setFlowError] = useState('')
  const [checking, setChecking] = useState(false)
  async function analyzeFlows() {
    if (!flowFile || checking) return
    setAnalysis(null); setFlowError(''); setChecking(true)
    try {
      if (flowFile.size > 40000) { setFlowError(t('monitorPage.idsFileSize')); return }
      const response = await fetch('/api/ids/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ csv_text: await flowFile.text() }) })
      if (!response.ok) { setFlowError(response.status === 422 ? t('monitorPage.idsInvalid') : t('monitorPage.idsError')); return }
      const data: { total: number; suspicious: number } = await response.json()
      setAnalysis(data)
    } catch { setFlowError(t('monitorPage.idsError')) } finally { setChecking(false) }
  }
  useEffect(() => {
    let active = true
    async function read(path: string, update: (data: MonitorData) => void) {
      try { const r = await fetch(path); if (!r.ok) throw new Error(); const data: MonitorData = await r.json(); if (active) update(data) }
      catch { if (active) update({ status: 'unavailable' }) }
    }
    const poll = () => { void read('/api/wifi/monitor', setWifi); void read('/api/ransomware/status', setFiles) }
    poll(); const timer = window.setInterval(poll, 10000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
  return <div className="password-page">
    <header className="page-heading"><p className="eyebrow">{t('monitorPage.eyebrow')}</p><div className="heading-with-info"><h1>{t('monitorPage.title')}</h1><InfoNote>{t('monitorPage.description')}</InfoNote></div></header>
    <div className="monitor-grid">
      <section className="glass-card monitor-card"><Wifi size={22} aria-hidden="true" /><h2>{t('monitorPage.wifi')}</h2><strong>{t(`monitorPage.wifiStatus.${wifi.status}`, { defaultValue: t('monitorPage.unavailable') })}</strong>{wifi.ssid && <p><bdi>{wifi.ssid}</bdi></p>}<Link className="text-link" to="/wifi">{t('monitorPage.openWifi')}</Link></section>
      <section className="glass-card monitor-card"><FileWarning size={22} aria-hidden="true" /><h2>{t('monitorPage.folder')}</h2><strong>{t(`monitorPage.folderStatus.${files.status}`, { defaultValue: t('monitorPage.unavailable') })}</strong>{typeof files.affected_files === 'number' && <p>{t('monitorPage.affected', { count: files.affected_files })}</p>}<Link className="text-link" to="/ransomware-alerts">{t('monitorPage.openFolder')}</Link></section>
      <section className="glass-card monitor-card"><Activity size={22} aria-hidden="true" /><h2>{t('monitorPage.ids')}</h2><strong>{t('monitorPage.idsOffline')}</strong><p>{t('monitorPage.idsNote')}</p>
        <label htmlFor="ids-file">{t('monitorPage.idsFile')}</label>
        <input id="ids-file" type="file" accept=".csv,text/csv" onChange={e => { setFlowFile(e.target.files?.[0] ?? null); setAnalysis(null); setFlowError('') }} />
        <button type="button" disabled={!flowFile || checking} onClick={analyzeFlows}>{t(checking ? 'monitorPage.idsChecking' : 'monitorPage.idsAction')}</button>
        {flowError && <p role="alert">{flowError}</p>}
        {analysis && <p role="status">{t('monitorPage.idsResult', { total: analysis.total, suspicious: analysis.suspicious })}</p>}
        <InfoNote>{t('monitorPage.idsLimit')}</InfoNote>
      </section>
    </div>
    <p className="waf-note">{t('monitorPage.limit')}</p>
  </div>
}
