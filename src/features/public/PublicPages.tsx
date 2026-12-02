import { useEffect, useRef, useState } from 'react'
import { Check, PackageCheck, QrCode, Recycle, ShieldCheck } from 'lucide-react'
import { Logo } from '@/shared/components/Logo'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import { booths, parseBoothCode, type PublicBooth } from './booths'

export type PublicView = 'landing' | 'scanner' | 'ticket'

const btnBase =
  "min-h-[42px] py-[10px] px-5 font-['Schibsted_Grotesk',sans-serif] text-[14px] font-bold border border-transparent rounded-[8px] inline-flex items-center justify-center whitespace-nowrap disabled:opacity-65 disabled:cursor-not-allowed"
const btnPrimary = 'text-[#fff] bg-[#1479D6] hover:bg-[#126AC2]'
const btnOutline = 'text-[#1479D6] bg-[#fff] border-[#C9D5E2] hover:bg-[#e0eefa]'
const btnWide = 'w-full min-h-[46px] mt-4'
const scanCornerBase = 'absolute w-[30px] h-[30px] border-[#82BAFF] border-solid border-0'
const sectionTitleClass = 'text-[31px] leading-[1.25] m-0 mb-3 max-[767px]:text-[23px] max-[767px]:mb-2'
const subtitleClass = 'm-0 mb-[22px] text-[#536474] text-[14px] leading-[1.5]'

const steps = [
  { label: 'Registered', description: 'You tag the device with its APCycle QR', Icon: QrCode },
  { label: 'Collected', description: 'A collector receives it at the booth', Icon: PackageCheck },
  { label: 'Assessed', description: 'A technician checks what can be saved', Icon: ShieldCheck },
  { label: 'Second life', description: 'Reused, repaired or responsibly recycled', Icon: Recycle },
]
const stats = [
  ['2,480+', 'Items recovered'],
  ['8.2 tonnes', 'E-waste diverted'],
  ['94%', 'Recovery rate'],
]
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

function PublicTopbar({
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

function Landing() {
  return (
    <main className="flex-1">
      <section className="bg-[linear-gradient(180deg,#24282F_0%,#343D4D_33.333%,#126AC2_66.667%,#168CE4_100%)] text-[#fff]">
        <div className="max-w-[1440px] mx-auto min-h-[490px] py-[25px] px-16 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-5 max-[1100px]:px-8 max-[767px]:flex max-[767px]:flex-col max-[767px]:items-stretch max-[767px]:min-h-[493px] max-[767px]:pt-[27px] max-[767px]:px-6 max-[767px]:pb-9 max-[767px]:gap-3">
          <div>
            <p className="text-[#D5E5F7] text-[14px] font-bold m-0 mb-[26px] max-[767px]:text-[11px] max-[767px]:mb-[22px]">
              APU SUSTAINABILITY INITIATIVE
            </p>
            <h1 className="text-[#FFFFFF] font-['Playfair_Display',Georgia,serif] font-normal text-[clamp(40px,4.6vw,66px)] leading-[1.24] m-0 mb-[26px] tracking-[-0.02em] max-[767px]:text-[35px] max-[767px]:leading-[1.32] max-[767px]:mb-[14px] max-[350px]:text-[30px]">
              Drop it. Track it.
              <span className="block text-[#E0EDFF] text-[0.925em] max-[767px]:text-[32px] max-[350px]:text-[27px]">
                Give it a second life.
              </span>
            </h1>
            <p className="max-w-[625px] text-[#D5E5F7] text-[19px] leading-[1.55] m-0 max-[767px]:text-[14px] max-[767px]:leading-[1.5]">
              Hand in old devices at a campus booth and follow each one from drop-off to reuse,
              repair or recycling.
            </p>
          </div>
          <img
            className="w-[min(100%,440px)] aspect-square object-contain justify-self-end max-[767px]:w-[222px] max-[767px]:h-[222px] max-[767px]:self-center max-[767px]:max-w-full"
            src={`${import.meta.env.BASE_URL}images/login-retro.png`}
            alt="Floating vintage computer and electronic components"
          />
        </div>
      </section>
      <div className="max-w-[1440px] mx-auto pt-[38px] px-16 pb-12 max-[1100px]:px-8 max-[767px]:pt-[30px] max-[767px]:px-6 max-[767px]:pb-9">
        <section id="how-it-works" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>How APCycle works</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>From drop-off to a second life.</p>
          <div className="grid grid-cols-4 gap-4 max-[1100px]:grid-cols-2 max-[767px]:grid-cols-1 max-[767px]:gap-[10px]">
            {steps.map(({ label, description, Icon }, i) => (
              <article
                className="border border-[#C9D5E2] bg-[#fff] rounded-[10px] min-h-[126px] py-[14px] px-4 max-[767px]:min-h-[66px] max-[767px]:py-[10px] max-[767px]:px-3 max-[767px]:flex max-[767px]:items-center max-[767px]:gap-[14px]"
                key={label}
              >
                <span
                  className={`grid place-items-center w-[44px] h-[44px] rounded-full border border-[#92B8DC] mb-[6px] max-[767px]:flex-[0_0_44px] max-[767px]:m-0 ${
                    i === 3 ? 'bg-[#C7E6FF] text-[#345776]' : 'bg-[#383F49] text-[#fff]'
                  }`}
                >
                  <Icon size={20} />
                </span>
                <div>
                  <h3 className="text-[16px] m-0 mb-[5px] max-[767px]:mb-1">{label}</h3>
                  <p className="text-[#536474] text-[13px] leading-[1.4] m-0 max-[767px]:text-[12px]">
                    {description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section
          className="mt-[22px] mb-10 min-h-[108px] bg-[#343D4D] rounded-[12px] grid grid-cols-3 items-center text-center py-4 px-2 text-[#fff] gap-[6px] max-[767px]:min-h-[84px] max-[767px]:py-3 max-[767px]:px-1 max-[767px]:mt-[26px] max-[767px]:mb-8 max-[767px]:gap-[3px]"
          aria-label="Environmental impact"
        >
          {stats.map(([value, label]) => (
            <div key={label}>
              <strong className="block text-[30px] leading-[1.3] max-[767px]:text-[19px] max-[350px]:text-[17px]">
                {value}
              </strong>
              <span className="block text-[#D5E5F7] text-[14px] mt-[5px] max-[767px]:text-[11px] max-[350px]:text-[10px]">
                {label}
              </span>
            </div>
          ))}
        </section>
        <section id="booth-slots" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>Collection booth slots</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>
            Check the schedule before you visit.
          </p>
          <div className="grid grid-cols-4 gap-4 max-[1100px]:grid-cols-2 max-[767px]:grid-cols-1 max-[767px]:gap-[14px]">
            {booths.map(b => (
              <article
                className="min-h-[172px] py-[15px] px-4 border border-[#C9D5E2] rounded-[12px] bg-[#fff]"
                key={b.id}
              >
                <h3 className="text-[16px] m-0 mb-[5px]">{b.name}</h3>
                <p className="text-[#536474] text-[13px] leading-[1.4] m-0">{b.location}</p>
                <strong className="block text-[13px] mt-4 mb-[6px]">{b.days}</strong>
                <p className="text-[#536474] text-[13px] leading-[1.4] m-0">{b.hours}</p>
                <small className="block text-[12px] text-[#536474] mt-[18px]">
                  Check availability at booth
                </small>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorConstructor = new (opts: { formats: string[] }) => Detector

function Scanner({ onJoin, onHome }: { onJoin: (booth: PublicBooth) => void; onHome: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const mounted = useRef(true)
  const joining = useRef(false)
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const stop = () => {
    stream.current?.getTracks().forEach(t => t.stop())
    stream.current = null
  }
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      stop()
    }
  }, [])
  const accept = (raw: string) => {
    if (joining.current) return
    const booth = parseBoothCode(raw)
    if (!booth) {
      setError('This is not a valid APCycle demo booth QR code. Ask a collector for assistance.')
      return
    }
    joining.current = true
    stop()
    onJoin(booth)
  }
  async function enableCamera() {
    if (busy || active) return
    const BarcodeDetector = (window as unknown as { BarcodeDetector?: DetectorConstructor })
      .BarcodeDetector
    if (!BarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
      setError(
        'QR scanning is not supported in this browser or connection. Use the demo code option below.',
      )
      return
    }
    setBusy(true)
    setError('')
    try {
      const detector = new BarcodeDetector({ formats: ['qr_code'] })
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      if (!mounted.current || joining.current) {
        media.getTracks().forEach(t => t.stop())
        return
      }
      stream.current = media
      if (!video.current) throw new Error('Camera view unavailable')
      video.current.srcObject = media
      await video.current.play()
      setActive(true)
      const tick = async () => {
        if (!mounted.current || !stream.current || joining.current || !video.current) return
        try {
          const found = await detector.detect(video.current)
          if (found.length) accept(found[0].rawValue)
        } catch {
          /* Retry the next frame. */
        }
        if (mounted.current && stream.current && !joining.current) window.setTimeout(tick, 300)
      }
      void tick()
    } catch {
      stop()
      if (mounted.current) {
        setActive(false)
        setError('Could not open the camera. Check permission and use HTTPS or localhost.')
      }
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  return (
    <main className="flex-1 w-[min(600px,100%)] mx-auto pt-5 px-5 pb-[26px] max-[767px]:pt-[10px]">
      <button
        className="border-0 bg-transparent text-[#1479D6] p-0 pb-3 text-[13px] font-bold"
        onClick={onHome}
      >
        ‹ Back to home
      </button>
      <section className="bg-[#fff] border border-[#C9D5E2] rounded-[16px] p-5">
        <span className="inline-flex items-center gap-[5px] rounded-[20px] py-[5px] px-3 font-bold text-[12px] bg-[#E0EEFA] text-[#1479D6]">
          No account required
        </span>
        <h1 className="text-[26px] leading-[1.2] mt-4 mb-[10px]">Join the queue</h1>
        <p className={`${subtitleClass} max-[767px]:mb-4`}>
          Scan the QR code displayed at your collection booth.
        </p>
        <div className="relative h-[252px] rounded-[12px] bg-[#24282F] overflow-hidden grid place-items-center">
          <video
            ref={video}
            playsInline
            muted
            className={`w-full h-full object-cover absolute inset-0 ${active ? 'visible' : 'invisible'}`}
          />
          <div className="relative w-[172px] h-[172px] rounded-[12px] grid place-items-center text-[#D5E5F7] bg-[rgba(52,61,77,0.30)] -mt-3">
            <i className={`${scanCornerBase} top-0 left-0 border-t-[3px] border-l-[3px] rounded-tl-[8px]`} />
            <i className={`${scanCornerBase} top-0 right-0 border-t-[3px] border-r-[3px] rounded-tr-[8px]`} />
            <i className={`${scanCornerBase} bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-[8px]`} />
            <i className={`${scanCornerBase} bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-[8px]`} />
            {!active && <QrCode size={40} />}
            <span className="absolute h-[2px] bg-[#6DB9FF] left-[9px] right-[9px] top-[64%]" />
          </div>
          <small className="absolute bottom-[10px] text-[#D5E5F7] text-[12px]">
            Align the booth QR code here
          </small>
        </div>
        <button
          className={`${btnBase} ${btnPrimary} ${btnWide}`}
          onClick={enableCamera}
          disabled={busy || active}
        >
          {busy ? 'Opening camera…' : active ? 'Camera active' : 'Enable camera'}
        </button>
        <p className="text-[#536474] text-center text-[12px] mt-2 mb-[14px]">
          Allow camera access when prompted.
        </p>
        {error && (
          <p className="text-[#B83A48] text-[13px] leading-[1.4]" role="alert">
            {error}
          </p>
        )}
        <div className="border-t border-[#C9D5E2] pt-3 text-center text-[#536474] text-[13px]">
          <p className="m-0 mb-1">Having trouble scanning?</p>
          <small>Ask a collector at the booth for assistance.</small>
          <details className="mt-[15px] text-left">
            <summary className="cursor-pointer text-[#1479D6]">Demo testing</summary>
            <p className="my-2">
              For local testing, use the sample payload below. This does not join a real queue.
            </p>
            <form
              onSubmit={e => {
                e.preventDefault()
                accept(code)
              }}
            >
              <label htmlFor="demo-booth">Demo booth code</label>
              <input
                id="demo-booth"
                className="w-full p-[10px] border border-[#C9D5E2] rounded-[8px] mt-[5px]"
                value={code}
                onChange={e => setCode(e.target.value)}
                placeholder="APCYCLE:BOOTH:A"
              />
              <button className={`${btnBase} ${btnOutline} ${btnWide}`} type="submit">
                Test code
              </button>
            </form>
            <button
              className={`${btnBase} ${btnOutline} ${btnWide}`}
              onClick={() => accept('APCYCLE:BOOTH:A')}
            >
              Simulate scan
            </button>
          </details>
        </div>
      </section>
    </main>
  )
}

function QueueTicket({
  booth,
  onLeave,
  onHome,
}: {
  booth: PublicBooth
  onLeave: () => void
  onHome: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  return (
    <main className="flex-1 w-[min(600px,100%)] mx-auto pt-5 px-5 pb-[26px] max-[767px]:pt-[10px]">
      <button
        className="border-0 bg-transparent text-[#1479D6] p-0 pb-3 text-[13px] font-bold"
        onClick={onHome}
      >
        ‹ Back to home
      </button>
      <section className="bg-[#fff] border border-[#C9D5E2] rounded-[16px] p-5 text-center">
        <span className="inline-flex items-center gap-[5px] rounded-[20px] py-[5px] px-3 font-bold text-[12px] bg-[#E3F3E9] text-[#247B66]">
          <Check size={14} /> You joined the queue
        </span>
        <h1 className="text-[26px] leading-[1.2] mt-4 mb-[10px]">Your queue ticket</h1>
        <p className={`${subtitleClass} max-[767px]:mb-4`}>{booth.name}</p>
        <div className="py-[18px] px-[10px] bg-[linear-gradient(180deg,#24282F,#1479D6)] rounded-[13px] text-[#fff] min-h-[170px] flex flex-col items-center justify-center gap-[6px]">
          <span className="text-[#D5E5F7] text-[12px]">YOUR QUEUE NUMBER</span>
          <strong className="text-[64px] leading-[1.15]">#06</strong>
          <small className="text-[#D5E5F7] text-[12px]">Guest ticket · Booth {booth.id}</small>
        </div>
        <div className="mt-[18px] mb-4 bg-[#F2F6FB] border border-[#C9D5E2] rounded-[10px] grid grid-cols-2 py-3 [&>div+div]:border-l [&>div+div]:border-[#C9D5E2]">
          <div>
            <strong className="text-[27px] block">5</strong>
            <small className="block text-[#536474] text-[12px] mt-[5px]">People ahead</small>
          </div>
          <div>
            <strong className="text-[27px] block">~15 min</strong>
            <small className="block text-[#536474] text-[12px] mt-[5px]">Estimated wait</small>
          </div>
        </div>
        <div className="bg-[#E0EEFA] rounded-[9px] text-left p-3 text-[14px]">
          <strong>Please stay near the booth.</strong>
          <p className="text-[12px] text-[#536474] mt-[6px] mb-0 leading-[1.5]">
            Keep this page open to view your queue status. A collector will call your number.
          </p>
        </div>
        <p className="text-[#536474] text-center text-[12px] mt-2 mb-[14px]">
          Demo ticket — sample queue data, not live.
        </p>
        <button className={`${btnBase} ${btnOutline} ${btnWide}`} onClick={() => setConfirm(true)}>
          Leave queue
        </button>
      </section>
      <Modal
        open={confirm}
        title="Leave the queue?"
        onClose={() => setConfirm(false)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Stay in queue
            </Button>
            <Button variant="danger" onClick={onLeave}>
              Leave queue
            </Button>
          </>
        }
      >
        <p>Your demo queue ticket will be removed.</p>
      </Modal>
    </main>
  )
}

export function PublicPages({
  view,
  booth,
  onHome,
  onLogin,
  onScanner,
  onJoin,
  onLeave,
}: {
  view: PublicView
  booth: PublicBooth | null
  onHome: () => void
  onLogin: () => void
  onScanner: () => void
  onJoin: (b: PublicBooth) => void
  onLeave: () => void
}) {
  return (
    <div className="public-site text-[#202830] bg-[#F2F6FB] min-h-[100dvh] flex flex-col">
      <PublicTopbar
        landing={view === 'landing'}
        onHome={onHome}
        onLogin={onLogin}
        onJoin={onScanner}
      />
      {view === 'scanner' ? (
        <Scanner onJoin={onJoin} onHome={onHome} />
      ) : view === 'ticket' && booth ? (
        <QueueTicket booth={booth} onLeave={onLeave} onHome={onHome} />
      ) : (
        <Landing />
      )}
      <PublicFooter />
    </div>
  )
}
