import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'
import { Activity, FileWarning, Globe, History, House, KeyRound, Link2, Monitor, Moon, Settings, ShieldAlert, Sun, Wifi, type LucideIcon } from 'lucide-react'
import type { Theme } from '../theme'
import { Logo } from './Logo'

export const routes = [
  ['/', 'nav.home'], ['/link-check', 'nav.link'], ['/password-check', 'nav.password'],
  ['/wifi', 'nav.wifi'], ['/network-monitor', 'nav.network'], ['/alerts-history', 'nav.history'],
  ['/security-events', 'nav.waf'], ['/ransomware-alerts', 'nav.ransomware'], ['/settings', 'nav.settings'],
] as const

export const routeIcons: Record<string, LucideIcon> = {
  '/': House, '/link-check': Link2, '/password-check': KeyRound, '/wifi': Wifi, '/network-monitor': Activity,
  '/alerts-history': History, '/security-events': ShieldAlert, '/ransomware-alerts': FileWarning, '/settings': Settings,
}
const themeOptions: Array<[Theme, LucideIcon]> = [['light', Sun], ['dark', Moon], ['system', Monitor]]

export function Navbar({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const { t, i18n } = useTranslation()
  const setLanguage = async (next: 'bn' | 'en') => {
    if (i18n.language === next) return
    await i18n.changeLanguage(next)
    try { localStorage.setItem('cybersathi-language', next) } catch { /* storage can be blocked */ }
  }
  return <><header className="navbar">
    <div className="navbar-top">
      <NavLink className="brand" to="/" aria-label={t('brand')}>
        <Logo size={44} />
        <span className="brand-copy"><strong>{t('brand')}</strong><small>{t('tagline')}</small></span>
      </NavLink>
      <div className="controls">
        <div className="segmented language-control" role="group" aria-label={t('language.label')}>
          <Globe className="segmented-icon" size={15} aria-hidden="true" />
          <button type="button" lang="bn" aria-pressed={i18n.language === 'bn'} className={i18n.language === 'bn' ? 'selected' : ''} onClick={() => void setLanguage('bn')}>বাংলা</button>
          <button type="button" lang="en" aria-pressed={i18n.language === 'en'} className={i18n.language === 'en' ? 'selected' : ''} onClick={() => void setLanguage('en')}>EN</button>
        </div>
        <div className="segmented theme-control" role="group" aria-label={t('theme.label')}>
          {themeOptions.map(([option, Icon]) => <button key={option} type="button" className={theme === option ? 'selected' : ''} aria-pressed={theme === option} aria-label={t(`theme.${option}`)} title={t(`theme.${option}`)} onClick={() => setTheme(option)}><Icon size={16} aria-hidden="true" /></button>)}
        </div>
      </div>
    </div>
  </header><nav className="all-navigation" aria-label={t('nav.primary')}>
      <ul className="primary-links">{routes.map(([path, key]) => { const Icon = routeIcons[path]; return <li key={path}><NavLink end={path === '/'} className={({ isActive }) => isActive ? 'active' : ''} to={path}><Icon size={16} strokeWidth={2} aria-hidden="true" /><span>{t(key)}</span></NavLink></li> })}</ul>
    </nav></>
}
