import { Fragment, useRef, useState } from 'react'
import { mockMode } from '@/services'
import { Logo } from '@/shared/components/Logo'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import { btnBase } from './classNames'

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

export function PublicFooter() {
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
        <p>{topic && footerInfo[topic]}</p>
      </Modal>
    </>
  )
}

export function PublicTopbar({
  onHome,
  onLogin,
  landing,
}: {
  onHome: () => void
  onLogin: () => void
  landing: boolean
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const closeMenu = () => setMenuOpen(false)

  return (
    <header
      className="sticky top-0 z-30 bg-[#24282F]"
      onKeyDown={event => {
        if (menuOpen && event.key === 'Escape') {
          closeMenu()
          menuButton.current?.focus()
        }
      }}
    >
      <div className="mx-auto grid min-h-[76px] max-w-[1440px] grid-cols-[auto_1fr_auto] items-center gap-4 px-16 max-[1100px]:px-8 max-[768px]:flex max-[768px]:min-h-[72px] max-[768px]:justify-between max-[768px]:pl-4 max-[768px]:pr-6">
        <button
          type="button"
          className={`${touchTarget} ${darkInteractive} shrink-0 border-0 bg-transparent p-0 [&_.logo]:gap-[11px] [&_.logo]:text-[24px] [&_.logo]:font-bold [&_.logo]:tracking-normal [&_.logo]:text-[#E0EDFF] [&_.logo>span]:translate-y-[3px] [&_.logo-mark]:-translate-y-0.5 [&_.logo-mark]:box-content [&_.logo-mark]:size-[27px] [&_.logo-mark]:rounded-[9px] [&_.logo-mark]:pt-[7px] [&_.logo-mark]:pr-[2px] [&_.logo-mark]:pb-[2px] [&_.logo-mark]:pl-[7px] max-[768px]:[&_.logo]:gap-2 max-[768px]:[&_.logo]:text-[18px] max-[768px]:[&_.logo-mark]:-translate-y-px ${
            menuOpen ? 'max-[768px]:[&_.logo]:text-white max-[768px]:[&_.logo-mark]:bg-white' : ''
          }`}
          aria-label="APCycle home"
          onClick={() => {
            closeMenu()
            onHome()
          }}
        >
          <Logo />
        </button>
        {landing && (
          <nav className="col-start-2 hidden items-center justify-self-center whitespace-nowrap min-[768px]:flex min-[768px]:gap-[clamp(12px,3.15vw,34px)] min-[1200px]:grid min-[1200px]:grid-cols-[140px_110px_130px_85px] min-[1200px]:translate-x-12" aria-label="Main navigation">
            {navLinks.map(([label, href]) => (
              <a
                key={href}
                className={`grid min-h-11 place-items-center text-[16px] leading-[22px] text-[#C8D3DA] no-underline hover:text-white ${darkLinkInteractive}`}
                href={href}
              >
                {label}
              </a>
            ))}
          </nav>
        )}
        <button
          type="button"
          className={`${btnBase} ${darkInteractive} col-start-3 min-w-[137px] rounded-full bg-[#1475BB] text-white hover:bg-[#12649F] max-[768px]:hidden`}
          onClick={onLogin}
        >
          Sign in
        </button>
        <button
          ref={menuButton}
          className={`hidden size-11 shrink-0 place-items-center rounded-[8px] border-0 bg-transparent p-0 hover:bg-white/10 max-[768px]:grid ${darkInteractive}`}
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
        className="absolute inset-x-0 top-full rounded-b-[12px] bg-[#24282F] px-4 pt-2 pb-4 min-[768px]:hidden"
        hidden={!menuOpen}
      >
        <nav className="flex flex-col gap-0.5 rounded-[12px] bg-[#343D4D] px-2 pt-2 pb-[10px]" aria-label="Mobile navigation">
          {landing && navLinks.map(([label, href]) => (
            <a key={href} href={href} onClick={closeMenu} className={menuRow}>{label}</a>
          ))}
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
        </nav>
      </div>
    </header>
  )
}
