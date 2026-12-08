import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleAlert, CircleCheck, CircleX, LoaderCircle, TriangleAlert, type LucideIcon } from 'lucide-react'
import { countGraphemes, evaluatePassword, type PasswordStrengthResult } from './strength'
import { StatusBadge } from '../../components/StatusBadge'
import type { OnlineCheckState } from './pwned'

type Props = { password: string; userInputs?: string[]; onlineResult?: OnlineCheckState }
const LEVEL_ICONS: LucideIcon[] = [CircleX, CircleAlert, TriangleAlert, CircleCheck, CircleCheck]

export function PasswordStrengthMeter({ password, userInputs, onlineResult }: Props) {
  const { t } = useTranslation()
  const [result, setResult] = useState<PasswordStrengthResult | null>(null)
  const [loading, setLoading] = useState(false)
  // Depend on the joined value, not the array identity, so callers can pass inline arrays safely.
  const inputsKey = userInputs?.join('\u0000')

  useEffect(() => {
    let active = true
    if (!password) { setResult(null); setLoading(false); return () => { active = false } }
    setLoading(true)
    const timer = window.setTimeout(() => {
      void evaluatePassword(password, inputsKey ? inputsKey.split('\u0000') : undefined).then((next) => {
        if (active) { setResult(next); setLoading(false) }
      })
    }, 150)
    return () => { active = false; window.clearTimeout(timer) }
  }, [password, inputsKey])

  const length = result?.lengthGraphemes ?? countGraphemes(password)
  const effectiveLevel = onlineResult?.status === 'found' ? 0 : result?.level
  const LevelIcon = effectiveLevel !== undefined ? LEVEL_ICONS[effectiveLevel] : null
  const levelClass = effectiveLevel !== undefined ? `level-${effectiveLevel}` : ''
  const feedbackKeys = result ? [...result.feedbackKeys] : []
  if (onlineResult?.status === 'found') feedbackKeys.unshift('breachedOnline')

  return <section className={`strength-meter ${levelClass}`} aria-live="polite" aria-atomic="true">
    <div className="strength-segments" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((segment) => <span key={segment} className={effectiveLevel !== undefined && segment <= effectiveLevel ? 'active' : ''} />)}
    </div>
    {loading && <p className="strength-loading"><LoaderCircle className="spin" size={16} aria-hidden="true" />{t('password.loading')}</p>}
    {!loading && result && LevelIcon && <>
      <div className="strength-summary">
        <strong className="strength-level"><LevelIcon size={20} aria-hidden="true" />{t(`password.levels.${onlineResult?.status === 'found' ? 'veryWeak' : result.levelKey}`)}</strong>
        <span className="strength-count">{t('password.count', { count: length })}</span>
      </div>
      <p className="strength-guidance">{t('password.lengthGuidance')}</p>
      {feedbackKeys.length > 0 && <ul className="feedback-list">{feedbackKeys.map((key) => <li key={key}>{key === 'breachedOnline' && onlineResult?.status === 'found' ? t('password.breachedOnline', { count: onlineResult.count }) : t(`password.feedback.${key}`)}</li>)}</ul>}
    </>}
    {onlineResult?.status === 'checking' && <p className="online-result"><LoaderCircle className="spin" size={16} aria-hidden="true" />{t('password.online.checking')}</p>}
    {onlineResult?.status === 'not-found' && <p className="online-result">{t('password.online.notFound')}</p>}
    {onlineResult?.status === 'unavailable' && <div className="online-result"><StatusBadge variant="unavailable" /><span>{t('password.online.unavailable')}</span></div>}
    {!password && <p className="strength-empty">{t('password.empty')} · {t('password.lengthGuidance')}</p>}
  </section>
}
