import { useEffect, useState } from 'react'
export type Theme = 'light' | 'dark' | 'system'
function initialTheme(): Theme {
  try { const value = localStorage.getItem('cybersathi-theme'); return value === 'light' || value === 'dark' || value === 'system' ? value : 'system' }
  catch { return 'system' }
}
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('cybersathi-theme', theme) } catch { /* storage can be blocked */ }
  }, [theme])
  return { theme, setTheme }
}

