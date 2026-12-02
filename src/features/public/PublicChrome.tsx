import { useState } from 'react'
import { Logo } from '@/shared/components/Logo'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import { btnBase, btnOutline, btnPrimary } from './publicStyles'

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
  onJoin,
  landing,
}: {
  onHome: () => void
  onLogin: () => void
  onJoin: () => void
  landing: boolean
}) {
  return (
    <header className="sticky top-0 z-30 bg-[#fff] border-b border-[#e1e8ef]">
      <div className="max-w-[1440px] mx-auto flex items-center gap-6 min-h-[76px] px-16 max-[1100px]:px-8 max-[767px]:min-h-[72px] max-[767px]:px-4 max-[767px]:gap-2 max-[350px]:px-[10px]">
        <button
          className="border-0 bg-transparent p-0 text-inherit shrink-0 [&_.logo]:text-[24px] [&_.logo]:font-bold [&_.logo]:gap-[10px] max-[767px]:[&_.logo]:text-[18px] max-[767px]:[&_.logo]:gap-2 max-[350px]:[&_.logo]:text-[16px] max-[350px]:[&_.logo]:gap-1 [&_.logo-mark]:bg-[#fff] [&_.logo-mark]:text-[#1479D6] max-[767px]:[&_.logo-mark]:w-9 max-[767px]:[&_.logo-mark]:h-9 max-[350px]:[&_.logo-mark]:w-7 [&_.logo>span:last-child_span]:text-inherit"
          aria-label="APCycle home"
          onClick={onHome}
        >
          <Logo />
        </button>
        <span className="text-[#536474] text-[14px] max-[1100px]:hidden">
          APU Sustainability Initiative
        </span>
        <nav
          className="ml-auto flex items-center gap-[14px] whitespace-nowrap max-[767px]:gap-2"
          aria-label="Main navigation"
        >
          {landing && (
            <>
              <a
                className="text-[#536474] text-[14px] no-underline py-[10px] px-3 hover:text-[#1479D6] max-[767px]:hidden"
                href="#how-it-works"
              >
                How it works
              </a>
              <a
                className="text-[#536474] text-[14px] no-underline py-[10px] px-3 hover:text-[#1479D6] max-[767px]:hidden"
                href="#booth-slots"
              >
                Booth slots
              </a>
            </>
          )}
          <button
            className={`${btnBase} ${btnOutline} hidden max-[767px]:inline-flex max-[767px]:py-[10px] max-[767px]:px-3 max-[767px]:text-[13px] max-[767px]:min-w-[108px] max-[350px]:min-w-0 max-[350px]:px-2`}
            onClick={onJoin}
          >
            Join Queue
          </button>
          <button
            className={`${btnBase} ${btnPrimary} min-w-[137px] max-[767px]:py-[10px] max-[767px]:px-3 max-[767px]:text-[13px] max-[767px]:min-w-[74px] max-[350px]:min-w-0 max-[350px]:px-2`}
            onClick={onLogin}
          >
            Sign in
          </button>
        </nav>
      </div>
    </header>
  )
}
