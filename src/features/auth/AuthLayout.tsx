import { type ReactNode } from 'react'
import {
  PackageCheck,
  QrCode,
  Recycle,
  ShieldCheck,
} from 'lucide-react'
import type { AuthView } from '@/types'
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
      <aside className="auth-art before:content-none after:hidden max-[767px]:hidden">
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
      <section className={`auth-content ${theme === 'v2' ? 'bg-[#F8F9FA]' : ''} max-[767px]:min-h-[100dvh] max-[767px]:justify-start max-[767px]:pt-4 max-[767px]:px-6 max-[767px]:pb-6`}>
        <div className="auth-mobile-logo max-[767px]:flex max-[767px]:items-center max-[767px]:justify-between max-[767px]:w-full max-[767px]:max-w-[498px] max-[767px]:m-0 max-[767px]:mb-9 max-[767px]:gap-[10px] max-[767px]:[&_.logo]:text-[20px] max-[767px]:[&_.link-button]:text-[13px]"><Logo /><button type="button" className="link-button" onClick={onHome}>Back to home</button></div>
        <button type="button" className="link-button absolute top-5 right-6 max-[767px]:hidden" onClick={onHome}>‹ Back to home</button>
        <div className={`auth-card auth-card--${view}`}>{children}</div>
        <p className="auth-footer max-[767px]:justify-center max-[767px]:text-center max-[767px]:flex-wrap">© 2026 Asia Pacific University <button>Privacy</button> <button>Help</button></p>
      </section>
    </main>
  )
}
