import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import bn from './locales/bn.json'
import en from './locales/en.json'

function savedLanguage(): 'bn' | 'en' {
  try { return localStorage.getItem('cybersathi-language') === 'en' ? 'en' : 'bn' }
  catch { return 'bn' }
}

void i18n.use(initReactI18next).init({
  resources: { bn: { translation: bn }, en: { translation: en } },
  lng: savedLanguage(), fallbackLng: 'bn', interpolation: { escapeValue: false },
})

document.documentElement.lang = i18n.language
i18n.on('languageChanged', (language) => { document.documentElement.lang = language })
export default i18n

