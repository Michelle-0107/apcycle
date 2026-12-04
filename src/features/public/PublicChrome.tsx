import { Fragment, useRef, useState } from 'react'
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
const menuRow = 'flex min-h-12 w-full items-center rounded-[6px] px-4 text-left text-[15px] text-white no-underline hover:bg-white/10'

type FooterTopic = 'Privacy' | 'Help' | 'Contact'
const footerInfo: Record<FooterTopic, string> = {
  Privacy:
    'This student project uses demonstration data. Guest queue tickets are held in this browser session. Camera frames are processed locally and are not uploaded by this demo.',
  Help: 'Check booth slots before visiting. On a mobile device, choose Join Queue and scan a booth QR code. Ask the collector for help if you cannot scan.',
  Contact:
    'For assistance, please speak with the collector at an APCycle collection booth. Official project contact details will be provided by the project team.',
}

export function PublicFooter() {
  const [topic, setTopic] = useState<FooterTopic | null>(null)
  return (
    <>
      <footer className="mt-auto bg-[linear-gradient(130.894deg,#0B3154_0%,#081E31_88.496%)] font-['Inter',system-ui,sans-serif] text-[#E8F3F7] max-[767px]:bg-[linear-gradient(109.779deg,#0B3154_0%,#081E31_88.496%)]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-16 py-5 max-[1100px]:px-8 max-[767px]:gap-[14px] max-[767px]:px-6 max-[767px]:py-6">
          <div className="flex items-center justify-between gap-3 max-[767px]:flex-col max-[767px]:gap-[14px]">
            <div className="flex flex-col gap-[5px] max-[767px]:items-center">
              <div className="[&_.logo]:gap-2 [&_.logo]:text-[20px] [&_.logo]:leading-6 [&_.logo]:font-semibold [&_.logo]:tracking-normal [&_.logo]:text-[#E8F3F7] [&_.logo-mark]:size-6 [&_.logo-mark]:rounded-[6px] max-[767px]:[&_.logo]:min-h-[27px] max-[767px]:[&_.logo]:text-[22px] max-[767px]:[&_.logo]:leading-[27px]">
                <Logo light />
              </div>
              <p className="m-0 text-[10px] leading-3 text-[#C8D3DA] max-[767px]:text-[11px] max-[767px]:leading-[13px]">
                Drop it. Track it. Give it a second life.
              </p>
            </div>
            <nav className="flex items-center gap-[3px] text-[11px] leading-[13px] max-[767px]:text-[14px] max-[767px]:leading-[17px]" aria-label="Footer">
              {(['Privacy', 'Help', 'Contact'] as const).map((item, index) => (
                <Fragment key={item}>
                  {index > 0 && <span aria-hidden="true">·</span>}
                  <button
                    type="button"
                    className="border-0 bg-transparent p-0 text-inherit hover:underline"
                    onClick={() => setTopic(item)}
                  >
                    {item}
                  </button>
                </Fragment>
              ))}
            </nav>
          </div>
          <div className="h-px bg-[#C8D3DA]/20" aria-hidden="true" />
          <div className="flex justify-between gap-2 text-[9px] leading-[11px] max-[767px]:justify-center max-[767px]:text-center max-[767px]:text-[11px] max-[767px]:leading-[13px]">
            <p className="m-0 text-[#C8D3DA]">
              © 2026 Asia Pacific University.<span className="max-[767px]:hidden"> All rights reserved.</span>
            </p>
            <p className="m-0 max-[767px]:hidden">Campus E-Waste Recycling Initiative</p>
          </div>
        </div>
      </footer>
      <Modal
        open={topic !== null}
        title={topic ?? ''}
        onClose={() => setTopic(null)}
        actions={<Button onClick={() => setTopic(null)}>Got it</Button>}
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
      <div className="mx-auto grid min-h-[76px] max-w-[1440px] grid-cols-[auto_1fr_auto] items-center gap-4 px-16 max-[1100px]:px-8 max-[767px]:flex max-[767px]:min-h-[72px] max-[767px]:justify-between max-[767px]:pl-4 max-[767px]:pr-6">
        <button
          type="button"
          className={`shrink-0 border-0 bg-transparent p-0 [&_.logo]:gap-[11px] [&_.logo]:text-[24px] [&_.logo]:font-bold [&_.logo]:tracking-normal [&_.logo]:text-[#E0EDFF] [&_.logo>span]:translate-y-[3px] [&_.logo-mark]:-translate-y-0.5 [&_.logo-mark]:box-content [&_.logo-mark]:size-[27px] [&_.logo-mark]:rounded-[9px] [&_.logo-mark]:pt-[7px] [&_.logo-mark]:pr-[2px] [&_.logo-mark]:pb-[2px] [&_.logo-mark]:pl-[7px] max-[767px]:[&_.logo]:gap-2 max-[767px]:[&_.logo]:text-[18px] max-[767px]:[&_.logo-mark]:-translate-y-px ${
            menuOpen ? 'max-[767px]:[&_.logo]:text-white max-[767px]:[&_.logo-mark]:bg-white' : ''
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
                className="grid min-h-11 place-items-center text-[16px] leading-[22px] text-[#C8D3DA] no-underline hover:text-white"
                href={href}
              >
                {label}
              </a>
            ))}
          </nav>
        )}
        <button
          type="button"
          className={`${btnBase} col-start-3 min-w-[137px] rounded-full bg-[#1475BB] text-white hover:bg-[#12649F] max-[767px]:hidden`}
          onClick={onLogin}
        >
          Sign in
        </button>
        <button
          ref={menuButton}
          className="hidden size-11 shrink-0 place-items-center rounded-[8px] border-0 bg-transparent p-0 hover:bg-white/10 max-[767px]:grid"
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
            className={`${menuRow} border-0 bg-transparent`}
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
