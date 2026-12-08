import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LockKeyhole, Trash2, Wifi } from 'lucide-react'
import { InfoNote } from '../components/InfoNote'

type Profile = { id: string; ssid: string; security: string; bssid?: string }
function DeleteDialog({ profile, busy, onCancel, onConfirm }: { profile: Profile; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialog = ref.current
    if (dialog?.showModal) dialog.showModal()
    else dialog?.setAttribute('open', '')
    return () => { if (dialog?.open && dialog.close) dialog.close(); if (previous?.isConnected) previous.focus() }
  }, [])
  return <dialog ref={ref} className="glass-dialog" aria-labelledby="wifi-delete-title" aria-describedby="wifi-delete-description" onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}>
    <div className="glass-dialog-icon"><Trash2 size={24} aria-hidden="true" /></div>
    <p className="glass-dialog-eyebrow">{t('wifiDelete.eyebrow')}</p>
    <h2 id="wifi-delete-title">{t('wifiDelete.title')}</h2>
    <p id="wifi-delete-description">{t('wifiDelete.description')}</p>
    <div className="glass-dialog-profile"><Wifi size={20} aria-hidden="true" /><span><strong><bdi>{profile.ssid}</bdi></strong><small>{profile.security}{profile.bssid ? ` · ${profile.bssid}` : ''}</small></span></div>
    <div className="glass-dialog-actions"><button type="button" className="glass-dialog-cancel" onClick={onCancel} disabled={busy} autoFocus>{t('wifiDelete.cancel')}</button><button type="button" className="glass-dialog-confirm" onClick={onConfirm} disabled={busy}><Trash2 size={16} aria-hidden="true" />{t('wifiDelete.button')}</button></div>
  </dialog>
}
export function TrustedWifi() {
  const { t } = useTranslation()
  const [ssid, setSsid] = useState('')
  const [security, setSecurity] = useState('WPA2')
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Profile | null>(null)
  const [current, setCurrent] = useState<{ status: string; ssid?: string } | null>(null)
  const [monitor, setMonitor] = useState<{ status: string; ssid?: string; reasons: string[]; checked_at?: string } | null>(null)
  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/wifi/profiles')
      if (!response.ok) throw new Error('unavailable')
      const data: { profiles: Profile[] } = await response.json()
      setProfiles(data.profiles)
    } catch { setMessage('unavailable') }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    let active = true
    const poll = async () => { try { const r = await fetch('/api/wifi/monitor'); if (!r.ok) throw new Error(); const value = await r.json(); if (active) setMonitor(value) } catch { if (active) setMonitor({ status: 'unavailable', reasons: [] }) } }
    void poll()
    const timer = window.setInterval(() => void poll(), 5000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/wifi/profiles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ssid, security }) })
      if (!response.ok) throw new Error('unavailable')
      setSsid(''); setMessage('saved'); await refresh()
    } catch { setMessage('unavailable') } finally { setBusy(false) }
  }
  async function checkCurrent() {
    try {
      const response = await fetch('/api/wifi/current')
      if (!response.ok) throw new Error('unavailable')
      setCurrent(await response.json())
    } catch { setCurrent({ status: 'unavailable' }) }
  }
  async function trustCurrent() {
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/wifi/trust-current', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      if (!response.ok) throw new Error('unavailable')
      setMessage('trusted'); await refresh()
    } catch { setMessage('trustUnavailable') } finally { setBusy(false) }
  }
  async function deleteProfile(profile: Profile) {
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/wifi/profiles/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: profile.id }) })
      if (!response.ok) throw new Error('unavailable')
      setPendingDelete(null); setMessage('deleted'); await refresh()
    } catch { setPendingDelete(null); setMessage('deleteFailed') } finally { setBusy(false) }
  }
  return <div className="password-page">
    <header className="page-heading"><p className="eyebrow">{t('wifiPage.eyebrow')}</p><div className="heading-with-info"><h1>{t('wifiPage.title')}</h1><InfoNote>{t('wifiPage.description')}</InfoNote></div></header>
    <section className="password-card glass-card">
      <div className="privacy-notice"><LockKeyhole size={22} aria-hidden="true" /><p><strong>{t('wifiPage.encrypted')}</strong><span>{t('wifiPage.noPassword')}</span></p></div>
      <div className="link-result" role="status"><span className="link-result-icon"><Wifi size={24} aria-hidden="true" /></span><div><span className="link-result-kicker">{t('wifiAuto.label')}</span><strong>{t(`wifiAuto.status.${monitor?.status || 'starting'}`, { defaultValue: t('wifiAuto.status.unavailable') })}</strong>{monitor?.ssid && <p><bdi>{monitor.ssid}</bdi></p>}{monitor?.reasons?.map(reason => <p key={reason}>{t(`wifiAuto.reasons.${reason}`)}</p>)}<p>{t('wifiAuto.scope')}</p></div></div>
      <div className="wifi-form"><button type="button" disabled={busy} onClick={() => void trustCurrent()}>{t('wifiAuto.trust')}</button></div>
      <form onSubmit={submit} className="wifi-form"><label htmlFor="wifi-ssid">{t('wifiPage.ssid')}</label><input id="wifi-ssid" value={ssid} maxLength={32} required onChange={e => setSsid(e.target.value)} /><label htmlFor="wifi-security">{t('wifiPage.security')}</label><select id="wifi-security" value={security} onChange={e => setSecurity(e.target.value)}>{['WPA2', 'WPA3', 'WPA2/WPA3', 'Open', 'Unknown'].map(item => <option key={item} value={item}>{item}</option>)}</select><button type="submit" disabled={busy}>{t('wifiPage.save')}</button></form>
      {message && <p role="status">{message === 'deleted' || message === 'deleteFailed' ? t(`wifiDelete.${message}`) : t(`wifiPage.${message}`)}</p>}
      <h2><Wifi size={20} aria-hidden="true" /> {t('wifiPage.savedProfiles')}</h2>
      {profiles.length ? <ul className="waf-event-list">{profiles.map(profile => <li key={profile.id}><strong><bdi>{profile.ssid}</bdi></strong><span>{profile.security}</span>{profile.bssid && <span>BSSID: <bdi>{profile.bssid}</bdi></span>}<button className="wifi-delete" type="button" disabled={busy} aria-label={t('wifiDelete.label', { ssid: profile.bssid ? `${profile.ssid} (${profile.bssid})` : profile.ssid })} onClick={() => setPendingDelete(profile)}><Trash2 size={16} aria-hidden="true" />{t('wifiDelete.button')}</button></li>)}</ul> : <p>{t('wifiPage.empty')}</p>}
      <div className="wifi-form"><button type="button" onClick={() => void checkCurrent()}>{t('wifiPage.checkCurrent')}</button></div>
      {current && <p role="status">{t(`wifiPage.current.${current.status}`)} {current.ssid && <strong><bdi>{current.ssid}</bdi></strong>}</p>}
      <InfoNote>{t('wifiAuto.limitation')}</InfoNote>
    </section>
    {pendingDelete && <DeleteDialog profile={pendingDelete} busy={busy} onCancel={() => setPendingDelete(null)} onConfirm={() => void deleteProfile(pendingDelete)} />}
  </div>
}
