import { Route, Routes } from 'react-router-dom'
import { Navbar, routes } from './components/Navbar'
import { Home } from './pages/Home'
import { Placeholder } from './pages/Placeholder'
import { PasswordCheck } from './pages/PasswordCheck'
import { LinkCheck } from './pages/LinkCheck'
import { WafEvents } from './pages/WafEvents'
import { TrustedWifi } from './pages/TrustedWifi'
import { RansomwareAlerts } from './pages/RansomwareAlerts'
import { Monitor } from './pages/Monitor'
import { History } from './pages/History'
import { Settings } from './pages/Settings'
import { useTheme } from './theme'
import { useTranslation } from 'react-i18next'
export default function App() {
  const { theme, setTheme } = useTheme(); const { t } = useTranslation()
  return <><Navbar theme={theme} setTheme={setTheme} /><main><Routes><Route path="/" element={<Home />} /><Route path="/password-check" element={<PasswordCheck />} /><Route path="/link-check" element={<LinkCheck />} /><Route path="/wifi" element={<TrustedWifi />} /><Route path="/security-events" element={<WafEvents />} /><Route path="/ransomware-alerts" element={<RansomwareAlerts />} /><Route path="/network-monitor" element={<Monitor />} /><Route path="/alerts-history" element={<History />} /><Route path="/settings" element={<Settings theme={theme} setTheme={setTheme} />} />{routes.slice(1).filter(([path]) => !['/password-check', '/link-check', '/security-events', '/wifi', '/ransomware-alerts', '/network-monitor', '/alerts-history', '/settings'].includes(path)).map(([path, key]) => <Route key={path} path={path} element={<Placeholder titleKey={key} />} />)}</Routes></main><footer>{t('footer.note')}</footer></>
}

