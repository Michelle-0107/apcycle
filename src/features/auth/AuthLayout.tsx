import { type ReactNode } from 'react'
import {
  PackageCheck,
  QrCode,
  Recycle,
  ShieldCheck,
} from 'lucide-react'
import type { AuthView } from '@/types/index'
import { Logo } from '@/shared/components/Logo'

// Default to the approved Retro Blue theme; ?loginTheme=v2 or v3 previews the alternatives.
const loginThemes = {
  v1: 'login-editorial.png',
  v2: 'login-retro.png',
  v3: 'login-airy.png',
} as const
function getLoginTheme(): keyof typeof loginThemes {
  const requested = new URLSearchParams(window.location.search).get('loginTheme')
  const value = requested || import.meta.env.VITE_LOGIN_THEME || 'v2'
  return value === 'v2' || value === 'v3' ? value : 'v1'
}

export function AuthLayout({ children, view, onHome }: { children: ReactNode; view: AuthView; onHome: () => void }) {
  const theme = getLoginTheme()
  return (
    <main className={`auth-layout auth-layout--${view} auth-theme-${theme}`}>
      <aside className="auth-art">
        <div className="auth-art-top"><Logo light /><span>APU Sustainability Initiative</span></div>
                <div className="auth-visual">
          <h1>Drop it. Track it.<br /><span>Give it a second life.</span></h1>
          <p>Hand in old devices at a campus booth and follow each one from drop-off to reuse, repair or recycling.</p>
          <img className="auth-illustration" src={`${import.meta.env.BASE_URL}images/${loginThemes[theme]}`} alt="" />
          <ol className="journey" aria-label="How a device moves through APCycle">
            <li><span className="journey-node"><QrCode size={18} /></span><span><strong>Registered</strong><small>You tag the device with its APCycle QR</small></span></li>
            <li><span className="journey-node"><PackageCheck size={18} /></span><span><strong>Collected</strong><small>A collector receives it at the booth</small></span></li>
            <li><span className="journey-node"><ShieldCheck size={18} /></span><span><strong>Assessed</strong><small>A technician checks what can be saved</small></span></li>
            <li className="journey-end"><span className="journey-node"><Recycle size={18} /></span><span><strong>Second life</strong><small>Reused, repaired or responsibly recycled</small></span></li>
          </ol>
          
        </div>
        <div className="auth-impact">
          <span><strong>2,480+</strong><small>Items recovered</small></span>
          <i />
          <span><strong>8.2 tonnes</strong><small>E-waste diverted</small></span>
          <i />
          <span><strong>94%</strong><small>Recovery rate</small></span>
        </div>
      </aside>
      <section className="auth-content">
        <div className="auth-mobile-logo"><Logo /><button type="button" className="link-button" onClick={onHome}>Back to home</button></div>
        <button type="button" className="auth-desktop-back link-button" onClick={onHome}>‹ Back to home</button>
        <div className={`auth-card auth-card--${view}`}>{children}</div>
        <p className="auth-footer">© 2026 Asia Pacific University <button>Privacy</button> <button>Help</button></p>
      </section>
    </main>
  )
}
