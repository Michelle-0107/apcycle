import { isValidElement, useState, type ReactNode } from 'react'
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
import { PublicShell, withoutLandingHash } from '../public/PublicChrome'
import { AuthFormSkeleton, AuthHeroSkeleton } from './AuthFormSkeleton'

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

function AuthHero({ theme }: { theme: keyof typeof loginThemes }) {
  return (
    <aside className="auth-art before:content-none after:hidden bg-[image:var(--auth-bg)] min-w-0 hidden lg:flex min-h-screen py-[35px] px-[clamp(24px,3.3vw,62px)] pb-10 gap-9">
      <div className="auth-art-top gap-[10px] flex-wrap [&_.logo]:text-[var(--auth-title)] [&_.logo>span:last-child_span]:text-[var(--auth-title)] [&_.logo-mark]:w-10 [&_.logo-mark]:h-10 [&_.logo-mark]:bg-[#fff] [&_.logo-mark]:text-[var(--auth-action)] [&>span]:text-[var(--auth-title)] [&>span]:bg-[var(--auth-label)] [&>span]:border [&>span]:border-[var(--auth-line)] [&>span]:text-[13px] [&>span]:rounded-[6px]"><Logo light /><span>APU Sustainability Initiative</span></div>
      <div className="auth-visual w-full m-0 flex-1 flex flex-col justify-center">
        <h1 className="[font-family:var(--auth-heading-font)] [font-weight:var(--auth-heading-weight)] text-[var(--auth-title)] text-[clamp(31px,2.7vw,51px)] tracking-[-0.015em] leading-[1.18] m-0 mb-[15px]">Drop it. Track it.<br /><span className="[font-style:var(--auth-second-style)] text-[var(--auth-second)]">Give it a second life.</span></h1>
        <p className="text-[var(--auth-copy)] text-[clamp(14px,1.05vw,19px)] leading-[1.45] max-w-[640px] m-0 mb-[30px]">Hand in old devices at a campus booth and follow each one from drop-off to reuse, repair or recycling.</p>
        <img className="auth-illustration absolute right-[-2%] top-[37%] w-[48%] aspect-square object-contain pointer-events-none z-0 min-[901px]:max-[1200px]:w-[39%] min-[901px]:max-[1200px]:right-[-4%]" src={`${import.meta.env.BASE_URL}images/${loginThemes[theme]}`} alt="" />
        <ol className="journey list-none p-0 relative z-[1] w-[53%] m-0 min-[901px]:max-[1200px]:w-[60%] before:content-[''] before:absolute before:left-[21px] before:top-[22px] before:bottom-[22px] before:w-[2px] before:bg-[var(--auth-line)] [&_li]:grid [&_li]:grid-cols-[44px_minmax(0,1fr)] [&_li]:min-h-[72px] [&_li]:gap-4 [&_li]:py-2 [&_li]:px-0 [&_.journey-node]:w-11 [&_.journey-node]:h-11 [&_.journey-node]:rounded-full [&_.journey-node]:grid [&_.journey-node]:place-items-center [&_.journey-node]:text-[var(--auth-node-icon)] [&_.journey-node]:bg-[var(--auth-node)] [&_.journey-node]:border [&_.journey-node]:border-[var(--auth-line)] [&_.journey-node]:z-[1] [&>li>span:last-child]:flex [&>li>span:last-child]:flex-col [&>li>span:last-child]:gap-[2px] [&_strong]:text-[var(--auth-title)] [&_strong]:text-[18px] [&_small]:text-[var(--auth-copy)] [&_small]:text-[14px]" aria-label="How a device moves through APCycle">
          <li><span className="journey-node"><QrCode size={18} /></span><span><strong>Registered</strong><small>Declare your device and get a plain-text ID tag</small></span></li>
          <li><span className="journey-node"><PackageCheck size={18} /></span><span><strong>Collected</strong><small>A collector receives it at the booth</small></span></li>
          <li><span className="journey-node"><ShieldCheck size={18} /></span><span><strong>Assessed</strong><small>A technician checks what can be saved</small></span></li>
          <li className="journey-end"><span className={`journey-node ${END_NODE_CLASSES[theme]} !border-[var(--auth-line)]`}><Recycle size={18} /></span><span><strong>Second life</strong><small>Reused, repaired or responsibly recycled</small></span></li>
        </ol>
      </div>
      {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && (
        <div className="auth-impact gap-6 flex-wrap [&_strong]:text-[var(--auth-title)] [&_strong]:text-[26px] [&_small]:text-[var(--auth-copy)] [&_small]:text-[14px]">
          <span><strong>2,480+</strong><small>Items recovered</small></span>
          <i className="hidden" />
          <span><strong>8.2 tonnes</strong><small>E-waste diverted</small></span>
          <i className="hidden" />
          <span><strong>94%</strong><small>Recovery rate</small></span>
        </div>
      )}
    </aside>
  )
}

export function AuthLayout({ children, view, onHome }: { children: ReactNode; view: AuthView; onHome: () => void }) {
  const theme = getLoginTheme()
  const [infoTopic, setInfoTopic] = useState<FooterTopic | null>(null)
  const loading = isValidElement(children) && children.type === AuthFormSkeleton
  return (
    <PublicShell mobileOnly onHome={onHome} footerInfo={FOOTER_INFO}>
      <main
        style={AUTH_THEME_VARS[theme] as React.CSSProperties}
        className={`auth-layout auth-layout--${view} auth-theme-${theme} grid-cols-[minmax(0,.94fr)_minmax(0,1.06fr)] text-[var(--auth-form-text)] max-lg:flex max-lg:min-h-0 max-lg:grow max-lg:flex-col max-lg:bg-transparent`}
      >
        {loading ? <AuthHeroSkeleton /> : <AuthHero theme={theme} />}
        <section className={`auth-content py-10 px-[clamp(24px,5vw,100px)] pb-6 ${theme === 'v2' ? 'lg:bg-[#F8F9FA]' : 'lg:bg-white'} max-lg:min-h-0 max-lg:grow max-lg:px-4 max-lg:pt-4 max-lg:pb-10 sm:max-lg:px-6 sm:max-lg:pt-6 sm:max-lg:pb-12 [&_h2]:text-[var(--auth-form-text)] [&_.auth-heading_h2]:text-[32px] max-[900px]:[&_.auth-heading_h2]:text-[28px] [&_.auth-heading_p]:text-[var(--auth-form-muted)] max-[900px]:[&_.auth-form]:gap-[14px] [&_.auth-switch]:text-[var(--auth-form-muted)] max-[900px]:[&_.role-grid]:grid-cols-2 max-[900px]:[&_.role-grid]:gap-2`}>
          <div className={view === 'register' ? 'w-full max-w-[560px]' : 'w-full max-w-[498px]'}>
            <button
              type="button"
              className="link-button mb-2 min-h-11 lg:absolute lg:top-5 lg:right-6 lg:mb-0 lg:min-h-0"
              onClick={withoutLandingHash(onHome)}
            >
              ‹ Back to home
            </button>
            <div className="auth-card w-full max-lg:rounded-[14px] max-lg:border max-lg:border-solid max-lg:border-[var(--border)] max-lg:bg-white max-lg:px-5 max-lg:py-6 max-lg:shadow-[var(--shadow)] sm:max-lg:p-8 max-lg:[--primary:#1479D6] max-lg:[--primary-hover:#355A85] max-lg:[&_.auth-heading_h2]:mt-0">
              {children}
            </div>
          </div>
          <p className="auth-footer static hidden lg:flex flex-wrap mt-[26px] mb-0 gap-3 text-[13px] text-[var(--auth-form-muted)] justify-center">
            © 2026 Asia Pacific University
            <button type="button" onClick={() => setInfoTopic('Privacy')}>Privacy</button>
            <button type="button" onClick={() => setInfoTopic('Help')}>Help</button>
          </p>
        </section>
      </main>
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
    </PublicShell>
  )
}
