import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'

export function InfoNote({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return <details className="info-note"><summary aria-label={t('information.label')} title={t('information.label')}><Info size={17} aria-hidden="true" /></summary><div className="info-note-content">{children}</div></details>
}
