import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff, Lightbulb, ShieldCheck } from 'lucide-react'
import { PasswordStrengthMeter } from '../features/password/PasswordStrengthMeter'
import { checkPwned, type OnlineCheckState } from '../features/password/pwned'
import { InfoNote } from '../components/InfoNote'

export function PasswordCheck() {
  const { t } = useTranslation()
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [onlineEnabled, setOnlineEnabled] = useState(false)
  const [onlineResult, setOnlineResult] = useState<OnlineCheckState>(null)
  useEffect(() => () => setPassword(''), [])
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    if (!onlineEnabled || !password) {
      setOnlineResult(null)
      return () => controller.abort()
    }
    setOnlineResult({ status: 'checking' })
    const timer = window.setTimeout(() => {
      void checkPwned(password, controller.signal).then((result) => {
        if (active && !controller.signal.aborted) setOnlineResult(result)
      })
    }, 600)
    return () => {
      active = false
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [onlineEnabled, password])
  return <div className="password-page">
    <header className="page-heading">
      <p className="eyebrow">{t('password.eyebrow')}</p>
      <div className="heading-with-info"><h1>{t('password.title')}</h1><InfoNote>{t('password.explainer')}</InfoNote></div>
    </header>
    <section className="password-card glass-card">
      <div className="privacy-notice">
        <ShieldCheck size={22} aria-hidden="true" />
        <p><strong>{t('password.privacyTitle')}</strong><span>{t(onlineEnabled ? 'password.privacyOnline' : 'password.privacy')}</span><span>{t('password.offlineCheck')}</span></p>
      </div>
      <label htmlFor="password-check-input">{t('password.label')}</label>
      <div className="password-field">
        <input id="password-check-input" type={visible ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" spellCheck={false} autoCapitalize="off" autoCorrect="off" maxLength={128} />
        <button type="button" aria-pressed={visible} aria-label={t(visible ? 'password.hide' : 'password.show')} onClick={() => setVisible((current) => !current)}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          <span>{t(visible ? 'password.hide' : 'password.show')}</span>
        </button>
      </div>
      <div className="online-check-option">
        <button type="button" role="switch" aria-checked={onlineEnabled} onClick={() => setOnlineEnabled((value) => !value)}>
          <span className="switch-track" aria-hidden="true"><span /></span>
          <span>{t('password.online.label')}</span>
        </button>
        <p>{t('password.online.explanation')}</p>
      </div>
      <PasswordStrengthMeter password={password} onlineResult={onlineResult} />
    </section>
    <aside className="tips-card glass-card">
      <h2><Lightbulb size={22} aria-hidden="true" />{t('password.tips.title')}</h2>
      <ul>
        <li>{t('password.tips.passphrase')}</li>
        <li>{t('password.tips.avoid')}</li>
        <li>{t('password.tips.manager')}</li>
        <li>{t('password.tips.reuse')}</li>
      </ul>
      <p>{t('password.disclaimer')}</p>
    </aside>
  </div>
}
