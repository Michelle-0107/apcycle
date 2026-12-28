import { useState, type ReactNode } from 'react'
import {
  PackageCheck,
  QrCode,
  Recycle,
  ShieldCheck,
} from 'lucide-react'
import { mockMode } from '@/services'
import type { AuthView } from '@/types'
import { Logo } from '@/shared/components/Logo'
import { CenteredModal } from '@/shared/components/CenteredModal'

type FooterTopic = 'Privacy' | 'Help'
const FOOTER_INFO: Record<FooterTopic, string> = {
  Privacy: import.meta.env.VITE_DATA_MODE !== 'api' && mockMode
    ? 'Demo mode uses local browser storage and sample accounts. Verification tokens and data stay inside this browser.'
    : 'APCycle collects only your account code, name, and email to manage drop-off bookings, item tracking, and Eco-Points.',
  Help: 'Sign in with your registered email address and password. Need help with an unverified or locked account? Speak with the collector on duty at Atrium Booth A (Level 3 Atrium).',
}

// Default to the approved Retro Blue theme; ?loginTheme=v2 or v3 previews the alternatives.
const loginThemes = {
  v1: 'login-editorial.png',
  v2: 'login-retro.png',
  v3: 'login-airy.png',
} as const

const AUTH_THEME_VARS: Record<keyof typeof loginThemes, Record<string, string>> = {
  v1: {
    '--auth-bg': 'linear-gradient(90deg,#4E76C0,#7BA0D6)',
    '--auth-title': '#fff',
    '--auth-second': '#F6F3EA',
    '--auth-copy': '#F3F7FB',
    '--auth-node': '#6D8EAE',
    '--auth-node-icon': '#fff',
    '--auth-line': '#BED0E0',
    '--auth-label': '#587A9C',
    '--auth-action': '#456F9D',
    '--auth-form-text': '#172B43',
    '--auth-form-muted': '#64788B',
    '--auth-heading-font': "'Playfair Display',Georgia,serif",
    '--auth-heading-weight': '400',
    '--auth-second-style': 'italic',
    '--primary': '#456F9D',
    '--primary-hover': '#355A85',
  },
  v2: {
    '--auth-bg': 'linear-gradient(180deg,#24282F 0%,#343D4D 33.333%,#126AC2 66.667%,#168CE4 100%)',
    '--auth-title': '#fff',
    '--auth-second': '#E0EDFF',
    '--auth-copy': '#D5E5F7',
    '--auth-node': '#383F49',
    '--auth-node-icon': '#fff',
    '--auth-line': '#92B8DC',
    '--auth-label': '#283746',
    '--auth-action': '#1479D6',
    '--auth-form-text': '#202830',
    '--auth-form-muted': '#536474',
    '--auth-heading-font': "'Playfair Display',Georgia,serif",
    '--auth-heading-weight': '400',
    '--auth-second-style': 'normal',
    '--primary': '#1479D6',
    '--primary-hover': '#355A85',
  },
  v3: {
    '--auth-bg': 'linear-gradient(180deg,#EAF6FC 0%,#CBE7F6 33.333%,#A0D0ED 66.667%,#D8EDF7 100%)',
    '--auth-title': '#173F62',
    '--auth-second': '#173F62',
    '--auth-copy': '#365D79',
    '--auth-node': '#fff',
    '--auth-node-icon': '#24658B',
    '--auth-line': '#9AC7E1',
    '--auth-label': '#DDEFF8',
    '--auth-action': '#257CB2',
    '--auth-form-text': '#173248',
    '--auth-form-muted': '#546D81',
    '--auth-heading-font': "'Schibsted Grotesk',system-ui,sans-serif",
    '--auth-heading-weight': '700',
    '--auth-second-style': 'normal',
    '--primary': '#257CB2',
    '--primary-hover': '#355A85',
  },
}

function getLoginTheme(): keyof typeof loginThemes {
  const requested = new URLSearchParams(window.location.search).get('loginTheme')
  const value = requested || import.meta.env.VITE_LOGIN_THEME || 'v2'
  return value === 'v2' || value === 'v3' ? value : 'v1'
}

const END_NODE_CLASSES: Record<keyof typeof loginThemes, string> = {
  v1: '!bg-[var(--auth-second)] !text-[#456F9D]',
  v2: '!bg-[#C7E6FF] !text-[#173F62]',
  v3: '!bg-[#B9E0EF] !text-[#173F62]',
}

export function AuthLayout({ children, view, onHome }: { children: ReactNode; view: AuthView; onHome: () => void }) {
  const theme = getLoginTheme()
  const [infoTopic, setInfoTopic] = useState<FooterTopic | null>(null)
  return (
    <main
      style={AUTH_THEME_VARS[theme] as React.CSSProperties}
      className={`auth-layout auth-layout--${view} auth-theme-${theme} grid-cols-[minmax(0,.94fr)_minmax(0,1.06fr)] bg-[#fff] text-[var(--auth-form-text)] max-[900px]:flex max-[900px]:flex-col max-[900px]:min-h-[100dvh]`}
    >
      <aside className={`auth-art before:content-none after:hidden bg-[image:var(--auth-bg)] min-w-0 flex min-h-screen py-[35px] px-[clamp(24px,3.3vw,62px)] pb-10 gap-9 max-[900px]:min-h-0 max-[900px]:pt-[17px] max-[900px]:px-6 max-[900px]:pb-[22px] max-[900px]:gap-4 max-[767px]:hidden max-[350px]:px-4 ${view !== 'login' ? 'max-[900px]:hidden' : ''}`}>
        <div className="auth-art-top gap-[10px] flex-wrap max-[900px]:flex-nowrap max-[900px]:gap-2 [&_.logo]:text-[var(--auth-title)] [&_.logo>span:last-child_span]:text-[var(--auth-title)] max-[900px]:[&_.logo]:text-[20px] max-[900px]:[&_.logo]:shrink-0 max-[350px]:[&_.logo]:text-[18px] [&_.logo-mark]:w-10 [&_.logo-mark]:h-10 [&_.logo-mark]:bg-[#fff] [&_.logo-mark]:text-[var(--auth-action)] [&>span]:text-[var(--auth-title)] [&>span]:bg-[var(--auth-label)] [&>span]:border [&>span]:border-[var(--auth-line)] [&>span]:text-[13px] [&>span]:rounded-[6px] max-[900px]:[&>span]:text-[11px] max-[900px]:[&>span]:leading-[1.25] max-[900px]:[&>span]:text-center max-[900px]:[&>span]:py-2 max-[900px]:[&>span]:px-[5px]"><Logo light /><span>APU Sustainability Initiative</span></div>
        <div className="auth-visual w-full m-0 flex-1 flex flex-col justify-center max-[900px]:block">
          <h1 className="[font-family:var(--auth-heading-font)] [font-weight:var(--auth-heading-weight)] text-[var(--auth-title)] text-[clamp(31px,2.7vw,51px)] tracking-[-0.015em] leading-[1.18] m-0 mb-[15px] max-[900px]:text-[29px] max-[900px]:leading-[1.24] max-[900px]:mb-[9px] max-[350px]:text-[26px]">Drop it. Track it.<br /><span className="[font-style:var(--auth-second-style)] text-[var(--auth-second)] max-[900px]:text-[27px] max-[350px]:text-[24px]">Give it a second life.</span></h1>
          <p className="text-[var(--auth-copy)] text-[clamp(14px,1.05vw,19px)] leading-[1.45] max-w-[640px] m-0 mb-[30px] max-[900px]:w-[64%] max-[900px]:max-w-full max-[900px]:text-[13px] max-[900px]:leading-[1.4] max-[900px]:min-h-[68px] max-[900px]:mb-5">Hand in old devices at a campus booth and follow each one from drop-off to reuse, repair or recycling.</p>
          <img className="auth-illustration absolute right-[-2%] top-[37%] w-[48%] aspect-square object-contain pointer-events-none z-0 min-[901px]:max-[1200px]:w-[39%] min-[901px]:max-[1200px]:right-[-4%] max-[900px]:w-[35%] max-[900px]:right-[-8px] max-[900px]:top-12 max-[900px]:max-h-[125px]" src={`${import.meta.env.BASE_URL}images/${loginThemes[theme]}`} alt="" />
          <ol className="journey list-none p-0 relative z-[1] w-[53%] m-0 min-[901px]:max-[1200px]:w-[60%] max-[900px]:w-full max-[900px]:mb-4 before:content-[''] before:absolute before:left-[21px] before:top-[22px] before:bottom-[22px] before:w-[2px] before:bg-[var(--auth-line)] [&_li]:grid [&_li]:grid-cols-[44px_minmax(0,1fr)] [&_li]:min-h-[72px] [&_li]:gap-4 [&_li]:py-2 [&_li]:px-0 max-[900px]:[&_li]:gap-[14px] max-[900px]:[&_li]:min-h-[65px] [&_.journey-node]:w-11 [&_.journey-node]:h-11 [&_.journey-node]:rounded-full [&_.journey-node]:grid [&_.journey-node]:place-items-center [&_.journey-node]:text-[var(--auth-node-icon)] [&_.journey-node]:bg-[var(--auth-node)] [&_.journey-node]:border [&_.journey-node]:border-[var(--auth-line)] [&_.journey-node]:z-[1] [&>li>span:last-child]:flex [&>li>span:last-child]:flex-col [&>li>span:last-child]:gap-[2px] [&_strong]:text-[var(--auth-title)] [&_strong]:text-[18px] max-[900px]:[&_strong]:text-[16px] [&_small]:text-[var(--auth-copy)] [&_small]:text-[14px] max-[900px]:[&_small]:text-[13px] max-[900px]:[&_small]:leading-[1.4]" aria-label="How a device moves through APCycle">
            <li><span className="journey-node"><QrCode size={18} /></span><span><strong>Registered</strong><small>Declare your device and get a plain-text ID tag</small></span></li>
            <li><span className="journey-node"><PackageCheck size={18} /></span><span><strong>Collected</strong><small>A collector receives it at the booth</small></span></li>
            <li><span className="journey-node"><ShieldCheck size={18} /></span><span><strong>Assessed</strong><small>A technician checks what can be saved</small></span></li>
            <li className="journey-end"><span className={`journey-node ${END_NODE_CLASSES[theme]} !border-[var(--auth-line)]`}><Recycle size={18} /></span><span><strong>Second life</strong><small>Reused, repaired or responsibly recycled</small></span></li>
          </ol>
        </div>
        {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && (
          <div className="auth-impact gap-6 flex-wrap max-[900px]:grid max-[900px]:grid-cols-3 max-[900px]:gap-[6px] max-[900px]:mt-0 [&_strong]:text-[var(--auth-title)] [&_strong]:text-[26px] max-[900px]:[&_strong]:text-[20px] max-[350px]:[&_strong]:text-[17px] [&_small]:text-[var(--auth-copy)] [&_small]:text-[14px] max-[900px]:[&_small]:text-[11px]">
            <span><strong>2,480+</strong><small>Items recovered</small></span>
            <i className="hidden" />
            <span><strong>8.2 tonnes</strong><small>E-waste diverted</small></span>
            <i className="hidden" />
            <span><strong>94%</strong><small>Recovery rate</small></span>
          </div>
        )}
      </aside>
      <section className={`auth-content min-h-screen ${theme === 'v2' ? 'bg-[#F8F9FA]' : 'bg-[#fff]'} py-10 px-[clamp(24px,5vw,100px)] pb-6 max-[900px]:min-h-0 max-[900px]:py-6 max-[900px]:px-6 max-[900px]:pb-5 max-[900px]:items-center max-[350px]:px-4 ${view !== 'login' ? 'max-[900px]:min-h-[100dvh]' : ''} max-[767px]:min-h-[100dvh] max-[767px]:justify-start max-[767px]:pt-4 max-[767px]:px-6 max-[767px]:pb-6 [&_h2]:text-[var(--auth-form-text)] [&_.auth-heading_h2]:text-[32px] max-[900px]:[&_.auth-heading_h2]:text-[28px] max-[900px]:[&_.auth-heading]:mb-[18px] [&_.auth-heading_p]:text-[var(--auth-form-muted)] max-[900px]:[&_.auth-form]:gap-[14px] [&_.auth-switch]:text-[var(--auth-form-muted)] max-[900px]:[&_.auth-switch]:mt-5 [&_.role-grid]:max-[900px]:grid-cols-2 [&_.role-grid]:max-[900px]:gap-2`}>
        <div className={`auth-mobile-logo hidden ${view !== 'login' ? 'max-[900px]:flex max-[900px]:mb-[30px]' : ''} max-[767px]:flex max-[767px]:items-center max-[767px]:justify-between max-[767px]:w-full max-[767px]:max-w-[498px] max-[767px]:m-0 max-[767px]:mb-9 max-[767px]:gap-[10px] max-[767px]:[&_.logo]:text-[20px] max-[767px]:[&_.link-button]:text-[13px]`}><Logo /><button type="button" className="link-button" onClick={onHome}>Back to home</button></div>
        <button type="button" className="link-button absolute top-5 right-6 max-[767px]:hidden" onClick={onHome}>‹ Back to home</button>
        <div className={`auth-card ${view === 'register' ? 'auth-card--register w-[min(560px,100%)]' : 'w-[min(498px,100%)]'} ${view === 'login' ? 'max-[767px]:bg-transparent max-[767px]:border-0 max-[767px]:p-0 max-[767px]:rounded-none max-[767px]:shadow-none' : ''}`}>{children}</div>
        <p className="auth-footer static flex-wrap mt-[26px] mb-0 gap-3 text-[13px] text-[var(--auth-form-muted)] flex justify-center max-[900px]:text-[12px] max-[767px]:justify-center max-[767px]:text-center max-[767px]:flex-wrap">
          © 2026 Asia Pacific University
          <button type="button" onClick={() => setInfoTopic('Privacy')}>Privacy</button>
          <button type="button" onClick={() => setInfoTopic('Help')}>Help</button>
        </p>
      </section>
      {infoTopic && (
        <CenteredModal
          title={infoTopic}
          onRequestClose={() => setInfoTopic(null)}
          maxWidthCls="sm:max-w-[420px]"
          footer={
            <button
              type="button"
              onClick={() => setInfoTopic(null)}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold"
            >
              Got it
            </button>
          }
        >
          <p className="m-0 text-[13.5px] leading-relaxed text-[#334155]">
            {FOOTER_INFO[infoTopic]}
          </p>
        </CenteredModal>
      )}
    </main>
  )
}
