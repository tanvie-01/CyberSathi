import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, ChevronUp, Link2, Search } from 'lucide-react'
import { StatusBadge } from '../components/StatusBadge'
import { routeIcons } from '../components/Navbar'
import { InfoNote } from '../components/InfoNote'

type ToolCardProps = { title: string; description: string; action: string; to: string; notImplemented?: boolean }

function ToolCard({ title, description, action, to, notImplemented }: ToolCardProps) {
  const Icon = routeIcons[to]
  return <article className="tool-card glass-card">
    <div className="tool-card-top"><span className="icon-tile" aria-hidden="true"><Icon size={22} strokeWidth={2} /></span>{notImplemented && <StatusBadge variant="not-implemented" />}</div>
    <h3>{title}</h3>
    <p>{description}</p>
    <Link className="text-link" to={to}>{action}<ArrowRight size={16} aria-hidden="true" /></Link>
  </article>
}

export function Home() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [url, setUrl] = useState('')
  const [showAllTools, setShowAllTools] = useState(false)
  const tools: ToolCardProps[] = [
    { title: t('home.tools.password.title'), description: t('home.tools.password.description'), action: t('home.tools.password.action'), to: '/password-check' },
    { title: t('home.tools.wifi.title'), description: t('home.tools.wifi.description'), action: t('home.tools.wifi.action'), to: '/wifi' },
    { title: t('home.tools.network.title'), description: t('home.tools.network.description'), action: t('home.tools.network.action'), to: '/network-monitor' },
    { title: t('home.tools.history.title'), description: t('home.tools.history.description'), action: t('home.tools.history.action'), to: '/alerts-history' },
    { title: t('home.tools.waf.title'), description: t('home.tools.waf.description'), action: t('home.tools.waf.action'), to: '/security-events' },
    { title: t('home.tools.ransomware.title'), description: t('home.tools.ransomware.description'), action: t('home.tools.ransomware.action'), to: '/ransomware-alerts' },
    { title: t('home.tools.settings.title'), description: t('home.tools.settings.description'), action: t('home.tools.settings.action'), to: '/settings' },
  ]
  const submit = (event: FormEvent) => {
    event.preventDefault()
    navigate('/link-check', { state: { url: url.trim() } })
  }
  return <div className="home-page">
    <section className="hero">
      <p className="eyebrow">{t('home.eyebrow')}</p>
      <h1>
        <span className="hero-title-line"><span className="hero-title-text">{t('home.titleLine1')}</span><span className="hero-scanner" aria-hidden="true"><Search /></span></span>
        <span className="hero-title-line hero-title-line--second"><span className="hero-title-text">{t('home.titleLine2')}</span><span className="hero-scanner" aria-hidden="true"><Search /></span></span>
      </h1>
      <div className="home-intro-info"><InfoNote>{t('home.intro')}</InfoNote></div>
    </section>

    <section className="link-card glass-card" aria-labelledby="link-card-title">
      <div className="link-card-heading"><span className="icon-tile" aria-hidden="true"><Link2 size={24} strokeWidth={2} /></span><div><h2 id="link-card-title">{t('home.link.title')}</h2><p>{t('home.link.description')}</p></div></div>
      <form onSubmit={submit}><label className="sr-only" htmlFor="home-url">{t('home.link.label')}</label><input id="home-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder={t('home.link.placeholder')} /><button type="submit"><span>{t('home.link.action')}</span><ArrowRight size={18} aria-hidden="true" /></button></form>
    </section>

    <section className="tools-section" aria-labelledby="tools-title">
      <div className="section-heading"><h2 id="tools-title">{t('home.tools.title')}</h2><button type="button" aria-expanded={showAllTools} aria-controls="safety-tools-grid" onClick={() => setShowAllTools((current) => !current)}><span>{t(showAllTools ? 'home.tools.showLess' : 'home.tools.viewAll')}</span>{showAllTools ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}</button></div>
      <div className="tools-grid" id="safety-tools-grid">
        {(showAllTools ? tools : tools.slice(0, 3)).map((tool) => <ToolCard key={tool.to} {...tool} />)}
      </div>
    </section>
  </div>
}
