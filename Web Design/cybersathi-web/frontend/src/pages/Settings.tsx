import { useTranslation } from 'react-i18next'
import type { Theme } from '../theme'
import { InfoNote } from '../components/InfoNote'

export function Settings({ theme, setTheme }: { theme: Theme; setTheme: (value: Theme) => void }) {
  const { t, i18n } = useTranslation()
  async function setLanguage(language: 'bn' | 'en') {
    await i18n.changeLanguage(language)
    try { localStorage.setItem('cybersathi-language', language) } catch { /* browser storage unavailable */ }
  }
  return <div className="password-page">
    <header className="page-heading"><p className="eyebrow">{t('settingsPage.eyebrow')}</p><div className="heading-with-info"><h1>{t('settingsPage.title')}</h1><InfoNote>{t('settingsPage.description')}</InfoNote></div></header>
    <section className="password-card glass-card">
      <div className="settings-row"><div><h2>{t('settingsPage.language')}</h2><p>{t('settingsPage.languageNote')}</p></div><div className="segmented" role="group" aria-label={t('language.label')}><button type="button" lang="bn" aria-pressed={i18n.language === 'bn'} className={i18n.language === 'bn' ? 'selected' : ''} onClick={() => void setLanguage('bn')}>বাংলা</button><button type="button" lang="en" aria-pressed={i18n.language === 'en'} className={i18n.language === 'en' ? 'selected' : ''} onClick={() => void setLanguage('en')}>English</button></div></div>
      <div className="settings-row"><div><h2>{t('settingsPage.appearance')}</h2><p>{t('settingsPage.appearanceNote')}</p></div><div className="segmented" role="group" aria-label={t('theme.label')}>{(['light', 'dark', 'system'] as const).map(value => <button key={value} type="button" aria-pressed={theme === value} className={theme === value ? 'selected' : ''} onClick={() => setTheme(value)}>{t(`theme.${value}`)}</button>)}</div></div>
      <p className="waf-note">{t('settingsPage.privacy')}</p>
    </section>
  </div>
}
