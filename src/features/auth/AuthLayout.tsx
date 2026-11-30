import { type ReactNode } from 'react'
import {
  PackageCheck,
  QrCode,
  Recycle,
  ShieldCheck,
} from 'lucide-react'
import type { AuthView } from '@/types/index'
import { Logo } from '@/shared/components/Logo'

export function AuthLayout({ children, view }: { children: ReactNode; view: AuthView }) {
  return (
    <main className="auth-layout">
      <aside className="auth-art">
        <div className="auth-art-top"><Logo light /><span>APU Sustainability Initiative</span></div>
                <div className="auth-visual">
          <h1>Drop it. Track it.<br />Give it a second life.</h1>
          <p>Hand in old devices at a campus booth and follow each one from drop-off to reuse, repair or recycling.</p>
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
        <div className="hidden max-[767px]:block max-[767px]:mx-auto max-[767px]:mt-0 max-[767px]:mb-[37px]"><Logo /></div>
        <div className={`auth-card auth-card--${view}`}>{children}</div>
        <p className="auth-footer">© 2026 Asia Pacific University <button>Privacy</button> <button>Help</button></p>
      </section>
    </main>
  )
}
