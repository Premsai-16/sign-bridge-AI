import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/index.css'
import App from './App.tsx'
import { recoverDeployment } from './lib/deploy-recovery'
import { hasPendingAccountSaves } from './lib/account'

window.addEventListener('vite:preloadError', event => {
  const hasDraft = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type=checkbox]):not([type=radio]), textarea')).some(field => Boolean(field.value.trim()))
  recoverDeployment(event, sessionStorage, () => window.location.reload(), hasPendingAccountSaves() || hasDraft, navigator.onLine)
})

// Apply theme class before React renders
const stored = localStorage.getItem('signbridge-theme')
const isDark = stored === 'dark'
document.documentElement.classList.toggle('dark', isDark)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // The conversation still works online when offline storage is unavailable.
    })
  })
}
