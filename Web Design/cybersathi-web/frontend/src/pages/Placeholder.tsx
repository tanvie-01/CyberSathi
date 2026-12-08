import { useTranslation } from 'react-i18next'
import { StatusBadge } from '../components/StatusBadge'
export function Placeholder({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation()
  return <section className="placeholder card"><StatusBadge variant="not-implemented" /><h1>{t(titleKey)}</h1><h2>{t('placeholder.title')} / {t('placeholder.bangla')}</h2><p>{t('placeholder.description')}</p></section>
}

