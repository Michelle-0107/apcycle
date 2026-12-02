import { useEffect, useRef, useState } from 'react'
import { QrCode } from 'lucide-react'
import { parseBoothCode, type PublicBooth } from './booths'
import { btnBase, btnOutline, btnPrimary, btnWide, scanCornerBase, subtitleClass } from './publicStyles'

type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorConstructor = new (opts: { formats: string[] }) => Detector

export function Scanner({
  onJoin,
  onHome,
}: {
  onJoin: (booth: PublicBooth) => void
  onHome: () => void
}) {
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
