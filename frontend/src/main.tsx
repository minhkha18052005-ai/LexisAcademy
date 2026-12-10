import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ACCENT_STORAGE_KEY, normalizeAccent } from './theme'

try {
  document.documentElement.dataset.accent = normalizeAccent(localStorage.getItem(ACCENT_STORAGE_KEY))
} catch {
  document.documentElement.dataset.accent = 'blue'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
