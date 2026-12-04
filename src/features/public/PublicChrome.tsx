import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Logo } from '@/shared/components/Logo'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import { btnBase, btnPrimary } from './classNames'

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
      <footer className="mt-auto min-h-[74px] bg-[#24282F] text-[#D5E5F7] flex items-center justify-between py-5 px-[max(24px,calc((100%-1312px)/2))] gap-[14px] text-[13px] max-[767px]:min-h-[104px] max-[767px]:flex-col max-[767px]:justify-center max-[767px]:text-center max-[767px]:px-4 max-[767px]:gap-[10px]">
        <span>© 2026 Asia Pacific University</span>
        <nav
          className="flex gap-3 items-center [&>button+button]:before:content-['·'] [&>button+button]:before:mr-3"
          aria-label="Footer"
        >
          {(['Privacy', 'Help', 'Contact'] as const).map(t => (
            <button
              key={t}
              type="button"
              className="border-0 p-1 bg-transparent text-inherit text-[13px] hover:underline"
              onClick={() => setTopic(t)}
            >
              {t}
            </button>
          ))}
        </nav>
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
  const closeMenu = () => setMenuOpen(false)
  const navLinks = [
    ['How it works', '#how-it-works'],
    ['Drop-off', '#drop-off'],
    ['Booth slots', '#booth-slots'],
    ['FAQs', '#faqs'],
  ] as const

  return (
    <header className={`sticky top-0 z-30 border-b ${landing ? 'bg-[#24282F] border-transparent' : 'bg-[#fff] border-[#e1e8ef]'}`}>
      <div className="max-w-[1440px] mx-auto flex items-center gap-6 min-h-[76px] px-16 max-[1100px]:px-8 max-[767px]:min-h-[72px] max-[767px]:px-4 max-[767px]:gap-2 max-[350px]:px-[10px]">
        <button
          className={`border-0 bg-transparent p-0 shrink-0 [&_.logo]:text-[24px] [&_.logo]:font-bold [&_.logo]:gap-[10px] max-[767px]:[&_.logo]:text-[18px] max-[767px]:[&_.logo]:gap-2 max-[350px]:[&_.logo]:text-[16px] max-[350px]:[&_.logo]:gap-1 max-[767px]:[&_.logo-mark]:w-9 max-[767px]:[&_.logo-mark]:h-9 max-[350px]:[&_.logo-mark]:w-7 ${landing ? '[&_.logo]:text-[#fff]' : 'text-inherit'}`}
          aria-label="APCycle home"
          onClick={onHome}
        >
          <Logo />
        </button>
        <span className={`text-[14px] max-[1100px]:hidden ${landing ? 'text-[#D5E5F7]' : 'text-[#536474]'}`}>
          APU Sustainability Initiative
        </span>
        <nav
          className="ml-auto flex items-center gap-[14px] whitespace-nowrap max-[767px]:gap-2"
          aria-label="Main navigation"
        >
          {landing && (
            <>
              {navLinks.map(([label, href]) => (
                <a
                  key={href}
                  className="text-[#E7F0FA] text-[14px] no-underline py-[10px] px-3 hover:text-[#fff] max-[767px]:hidden"
                  href={href}
                >
                  {label}
                </a>
              ))}
            </>
          )}
          <button
            className={`${btnBase} ${btnPrimary} min-w-[137px] rounded-full max-[767px]:hidden`}
            onClick={onLogin}
          >
            Sign in
          </button>
          <button
            className="hidden max-[767px]:grid place-items-center w-10 h-10 border border-white/25 rounded-[10px] bg-white/10 text-white"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="public-mobile-navigation"
            onClick={() => setMenuOpen(open => !open)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </nav>
      </div>
      {menuOpen && (
        <div id="public-mobile-navigation" className="hidden max-[767px]:block absolute inset-x-0 top-full border-t border-white/10 bg-[#24282F] px-5 py-3 shadow-[0_14px_24px_rgba(0,0,0,.2)]">
          <nav className="flex flex-col" aria-label="Mobile navigation">
            {landing && navLinks.map(([label, href]) => (
              <a key={href} href={href} onClick={closeMenu} className="py-3 text-[15px] text-[#E7F0FA] no-underline border-b border-white/10">
                {label}
              </a>
            ))}
            <button type="button" onClick={() => { closeMenu(); onLogin() }} className="mt-3 min-h-11 rounded-full border-0 bg-[#fff] text-[#104C92] font-semibold">
              Sign in
            </button>
          </nav>
        </div>
      )}
    </header>
  )
}
