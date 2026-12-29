import { Fragment, type ReactNode, useRef, useState } from 'react'
import { mockMode } from '@/services'
import { Logo } from '@/shared/components/Logo'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'

const chromeAssets = `${import.meta.env.BASE_URL}images/public-chrome/`
const navLinks = [
  ['How it works', '#how-it-works'],
  ['Drop-off', '#drop-off'],
  ['Booth slots', '#booth-slots'],
  ['FAQs', '#faqs'],
] as const
const touchTarget = 'inline-flex min-h-11 min-w-11 items-center justify-center'
const darkInteractive = 'focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 enabled:active:brightness-90'
const darkLinkInteractive = 'focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 active:brightness-90'
const menuRow = `flex min-h-12 w-full items-center rounded-[6px] px-4 text-left text-[15px] text-white no-underline hover:bg-white/10 ${darkLinkInteractive}`

type FooterTopic = 'Privacy' | 'Help' | 'Contact'
const footerInfo: Record<FooterTopic, string> = {
  Privacy: mockMode
    ? 'Demo mode uses local browser storage and sample data. Guest queue tickets are stored in this browser session, and camera frames stay local in this demo.'
    : 'Guest queue tickets stay tied to your active browser session. Account and drop-off records are processed only for APCycle campus e-waste collection and tracking.',
  Help: 'Check scheduled booth hours before visiting. On a mobile device, choose Join Queue and scan the live booth QR code during an open shift, or ask the collector for assistance.',
  Contact:
    'For drop-off assistance, speak with the collector on duty at Atrium Booth A (Level 3 Atrium) during scheduled hours.',
}

type FooterOverrides = Partial<Record<FooterTopic, string>>

export function withoutLandingHash(navigate: () => void) {
  return () => {
    navigate()
    if (navLinks.some(([, href]) => href === window.location.hash)) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
  }
}

export function PublicShell({
  children,
  onHome,
  onLogin,
  landing = false,
  mobileOnly = false,
  footerInfo,
}: {
  children: ReactNode
  onHome: () => void
  onLogin?: () => void
  landing?: boolean
  mobileOnly?: boolean
  footerInfo?: FooterOverrides
}) {
  return (
    <div className={`public-site text-[#202830] bg-[#F2F6FB] min-h-dvh flex flex-col ${mobileOnly ? 'lg:contents lg:[&>header]:hidden lg:[&>footer]:hidden' : ''}`}>
      <PublicTopbar landing={landing} onHome={withoutLandingHash(onHome)} onLogin={onLogin} />
      {children}
      <PublicFooter overrides={footerInfo} />
    </div>
  )
}

function PublicFooter({ overrides }: { overrides?: FooterOverrides }) {
  const [topic, setTopic] = useState<FooterTopic | null>(null)
  return (
    <>
      <footer className="mt-auto bg-[linear-gradient(130.894deg,#0B3154_0%,#081E31_88.496%)] font-['Inter',system-ui,sans-serif] text-[#E8F3F7] max-[768px]:bg-[linear-gradient(109.779deg,#0B3154_0%,#081E31_88.496%)]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-16 py-5 max-[1100px]:px-8 max-[768px]:gap-[14px] max-[768px]:px-6 max-[768px]:py-6">
          <div className="flex items-center justify-between gap-3 max-[768px]:flex-col max-[768px]:gap-[14px]">
            <div className="flex flex-col gap-[5px] max-[768px]:items-center">
              <div className="[&_.logo]:gap-2 [&_.logo]:text-[20px] [&_.logo]:leading-6 [&_.logo]:font-semibold [&_.logo]:tracking-normal [&_.logo]:text-[#E8F3F7] [&_.logo-mark]:size-6 [&_.logo-mark]:rounded-[6px] max-[768px]:[&_.logo]:min-h-[27px] max-[768px]:[&_.logo]:text-[22px] max-[768px]:[&_.logo]:leading-[27px]">
                <Logo light />
              </div>
              <p className="m-0 text-[10px] leading-3 text-[#C8D3DA] max-[768px]:text-[11px] max-[768px]:leading-[13px]">
                Drop it. Track it. Give it a second life.
              </p>
            </div>
            <nav className="flex items-center gap-[3px] text-[11px] leading-[13px] max-[768px]:text-[14px] max-[768px]:leading-[17px]" aria-label="Footer">
              {(['Privacy', 'Help', 'Contact'] as const).map((item, index) => (
                <Fragment key={item}>
                  {index > 0 && <span aria-hidden="true">·</span>}
                  <button
                    type="button"
                    className={`${touchTarget} border-0 bg-transparent p-0 text-inherit hover:underline ${darkInteractive}`}
                    onClick={() => setTopic(item)}
                  >
                    {item}
                  </button>
                </Fragment>
              ))}
            </nav>
          </div>
          <div className="h-px bg-[#C8D3DA]/20" aria-hidden="true" />
          <div className="flex justify-between gap-2 text-[9px] leading-[11px] max-[768px]:justify-center max-[768px]:text-center max-[768px]:text-[11px] max-[768px]:leading-[13px]">
            <p className="m-0 text-[#C8D3DA]">
              © 2026 Asia Pacific University.<span className="max-[768px]:hidden"> All rights reserved.</span>
            </p>
            <p className="m-0 max-[768px]:hidden">Campus E-Waste Recycling Initiative</p>
          </div>
        </div>
      </footer>
      <Modal
        open={topic !== null}
        title={topic ?? ''}
        onClose={() => setTopic(null)}
        actions={<Button className="min-h-11 transition-none" onClick={() => setTopic(null)}>Got it</Button>}
      >
        <p>{topic && (overrides?.[topic] ?? footerInfo[topic])}</p>
      </Modal>
    </>
  )
}

function PublicTopbar({
  onHome,
  onLogin,
  landing,
}: {
  onHome: () => void
  onLogin?: () => void
  landing: boolean
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeMenu = () => setMenuOpen(false)

  const sectionLinks = (mobile: boolean) => (landing || !onLogin) && navLinks.map(([label, href]) => (
    <a
      key={href}
      href={landing ? href : '/' + href}
      className={mobile ? menuRow : `inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium text-white/75 no-underline transition-colors hover:text-white ${darkLinkInteractive}`}
      onClick={event => {
        closeMenu()
        if (landing || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onHome()
        requestAnimationFrame(() => {
          window.history.replaceState(window.history.state, '', href)
          document.querySelector(href)?.scrollIntoView()
        })
      }}
    >
      {label}
    </a>
  ))

  return (
    <header
      className="sticky top-0 z-30 h-16 shrink-0 border-b [border-bottom-style:solid] border-white/10 bg-[#24282F]"
      onKeyDown={event => {
        if (menuOpen && event.key === 'Escape') {
          closeMenu()
          menuButton.current?.focus()
        }
      }}
    >
      <div className="relative z-10 mx-auto flex h-full max-w-[1440px] items-center justify-between px-16 max-[1100px]:px-8 max-lg:pl-4 max-lg:pr-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <button
          type="button"
          className={`${touchTarget} ${darkInteractive} shrink-0 border-0 bg-transparent p-0 lg:justify-self-start [&_.logo]:inline-flex [&_.logo]:items-center [&_.logo]:gap-2.5 [&_.logo]:text-[18px] [&_.logo]:font-bold [&_.logo]:leading-none [&_.logo]:tracking-[-0.02em] [&_.logo]:text-white [&_.logo-mark]:size-8 [&_.logo-mark]:rounded-lg`}
          aria-label="APCycle home"
          onClick={() => {
            closeMenu()
            onHome()
          }}
        >
          <Logo />
        </button>
        {(landing || !onLogin) && (
          <nav className="hidden items-center gap-8 lg:col-start-2 lg:flex lg:justify-self-center" aria-label="Main navigation">
            {sectionLinks(false)}
          </nav>
        )}
        {onLogin && (
          <button
            type="button"
            className={`${darkInteractive} hidden h-9 items-center justify-center rounded-full border-0 bg-[#1475BB] px-5 py-0 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#12649F] lg:col-start-3 lg:inline-flex lg:justify-self-end`}
            onClick={onLogin}
          >
            Sign in
          </button>
        )}
        <button
          ref={menuButton}
          className={`hidden size-11 shrink-0 place-items-center rounded-[8px] border-0 bg-transparent p-0 hover:bg-white/10 max-lg:grid ${darkInteractive}`}
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="public-mobile-navigation"
          onClick={() => setMenuOpen(open => !open)}
        >
          <img
            className="block"
            src={`${chromeAssets}${menuOpen ? 'menu-close' : 'menu-open'}.svg`}
            width={24}
            height={24}
            alt=""
          />
        </button>
      </div>
      <div
        id="public-mobile-navigation"
        className="absolute inset-x-0 top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-b-[12px] bg-[#24282F] px-4 pt-2 pb-4 lg:hidden"
        hidden={!menuOpen}
      >
        <nav className="flex flex-col gap-0.5 rounded-[12px] bg-[#343D4D] px-2 pt-2 pb-[10px]" aria-label="Mobile navigation">
          {sectionLinks(true)}
          {onLogin && (
            <button
              type="button"
              className={`${menuRow} border-0 bg-transparent enabled:active:brightness-90`}
              onClick={() => {
                closeMenu()
                onLogin()
              }}
            >
              {landing ? 'Track Item' : 'Sign in'}
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}
