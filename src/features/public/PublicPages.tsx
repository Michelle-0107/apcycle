import { useEffect, useRef, useState } from 'react'
import { Check, PackageCheck, QrCode, Recycle, ShieldCheck } from 'lucide-react'
import { Logo } from '@/shared/components/Logo'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import { booths, parseBoothCode, type PublicBooth } from './booths'

export type PublicView = 'landing' | 'scanner' | 'ticket'
const steps = [
  { label: 'Registered', description: 'You tag the device with its APCycle QR', Icon: QrCode },
  { label: 'Collected', description: 'A collector receives it at the booth', Icon: PackageCheck },
  { label: 'Assessed', description: 'A technician checks what can be saved', Icon: ShieldCheck },
  { label: 'Second life', description: 'Reused, repaired or responsibly recycled', Icon: Recycle },
]
const stats = [['2,480+', 'Items recovered'], ['8.2 tonnes', 'E-waste diverted'], ['94%', 'Recovery rate']]
type FooterTopic = 'Privacy' | 'Help' | 'Contact'
const footerInfo: Record<FooterTopic, string> = {
  Privacy: 'This student project uses demonstration data. Guest queue tickets are held in this browser session. Camera frames are processed locally and are not uploaded by this demo.',
  Help: 'Check booth slots before visiting. On a mobile device, choose Join Queue and scan a booth QR code. Ask the collector for help if you cannot scan.',
  Contact: 'For assistance, please speak with the collector at an APCycle collection booth. Official project contact details will be provided by the project team.',
}
export function PublicFooter() {
  const [topic, setTopic] = useState<FooterTopic | null>(null)
  return <><footer className="public-footer"><span>© 2026 Asia Pacific University</span><nav aria-label="Footer">{(['Privacy', 'Help', 'Contact'] as const).map(t => <button key={t} type="button" onClick={() => setTopic(t)}>{t}</button>)}</nav></footer><Modal open={topic !== null} title={topic ?? ''} onClose={() => setTopic(null)} actions={<Button onClick={() => setTopic(null)}>Got it</Button>}><p>{topic && footerInfo[topic]}</p></Modal></>
}
function PublicTopbar({ onHome, onLogin, onJoin, landing }: { onHome: () => void; onLogin: () => void; onJoin: () => void; landing: boolean }) {
  return <header className="public-topbar"><div className="public-nav-inner"><button className="public-brand" aria-label="APCycle home" onClick={onHome}><Logo /></button><span className="public-initiative">APU Sustainability Initiative</span><nav className="public-nav" aria-label="Main navigation">{landing && <><a className="public-anchor" href="#how-it-works">How it works</a><a className="public-anchor" href="#booth-slots">Booth slots</a></>}<button className="public-btn public-btn-outline public-join" onClick={onJoin}>Join Queue</button><button className="public-btn public-btn-primary" onClick={onLogin}>Sign in</button></nav></div></header>
}
function Landing() {
  return <main className="public-landing"><section className="public-hero"><div className="public-hero-inner"><div className="public-hero-copy"><p className="public-eyebrow">APU SUSTAINABILITY INITIATIVE</p><h1>Drop it. Track it.<span>Give it a second life.</span></h1><p className="public-description">Hand in old devices at a campus booth and follow each one from drop-off to reuse, repair or recycling.</p></div><img className="public-art" src={`${import.meta.env.BASE_URL}images/login-retro.png`} alt="Floating vintage computer and electronic components" /></div></section><div className="public-content"><section id="how-it-works" className="public-section"><h2>How APCycle works</h2><p className="public-subtitle">From drop-off to a second life.</p><div className="public-step-grid">{steps.map(({ label, description, Icon }, i) => <article className="public-step" key={label}><span className={`public-step-icon ${i === 3 ? 'public-step-icon-last' : ''}`}><Icon size={20} /></span><div><h3>{label}</h3><p>{description}</p></div></article>)}</div></section><section className="public-impact" aria-label="Environmental impact">{stats.map(([value, label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</section><section id="booth-slots" className="public-section public-booths"><h2>Collection booth slots</h2><p className="public-subtitle">Check the schedule before you visit.</p><div className="public-booth-grid">{booths.map(b => <article className="public-booth" key={b.id}><h3>{b.name}</h3><p>{b.location}</p><strong>{b.days}</strong><p>{b.hours}</p><small>Check availability at booth</small></article>)}</div></section></div></main>
}
type Detector = { detect: (source: HTMLVideoElement) => Promise<{rawValue: string}[]> }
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
  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null }
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; stop() } }, [])
  const accept = (raw: string) => {
    if (joining.current) return
    const booth = parseBoothCode(raw)
    if (!booth) { setError('This is not a valid APCycle demo booth QR code. Ask a collector for assistance.'); return }
    joining.current = true; stop(); onJoin(booth)
  }
  async function enableCamera() {
    if (busy || active) return
    const BarcodeDetector = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector
    if (!BarcodeDetector || !navigator.mediaDevices?.getUserMedia) { setError('QR scanning is not supported in this browser or connection. Use the demo code option below.'); return }
    setBusy(true); setError('')
    try {
      const detector = new BarcodeDetector({ formats: ['qr_code'] })
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      if (!mounted.current || joining.current) { media.getTracks().forEach(t => t.stop()); return }
      stream.current = media
      if (!video.current) throw new Error('Camera view unavailable')
      video.current.srcObject = media; await video.current.play(); setActive(true)
      const tick = async () => {
        if (!mounted.current || !stream.current || joining.current || !video.current) return
        try { const found = await detector.detect(video.current); if (found.length) accept(found[0].rawValue) } catch { /* Retry the next frame. */ }
        if (mounted.current && stream.current && !joining.current) window.setTimeout(tick, 300)
      }
      void tick()
    } catch { stop(); if (mounted.current) { setActive(false); setError('Could not open the camera. Check permission and use HTTPS or localhost.') } }
    finally { if (mounted.current) setBusy(false) }
  }
  return <main className="public-queue-main"><button className="public-back" onClick={onHome}>‹ Back to home</button><section className="public-queue-card"><span className="public-guest-badge">No account required</span><h1>Join the queue</h1><p className="public-subtitle">Scan the QR code displayed at your collection booth.</p><div className="public-camera"><video ref={video} playsInline muted className={active ? 'visible' : ''} /><div className="public-scan-guides"><i/><i/><i/><i/>{!active && <QrCode size={40}/>}<span className="public-scan-line" /></div><small>Align the booth QR code here</small></div><button className="public-btn public-btn-primary public-wide" onClick={enableCamera} disabled={busy || active}>{busy ? 'Opening camera…' : active ? 'Camera active' : 'Enable camera'}</button><p className="public-camera-hint">Allow camera access when prompted.</p>{error && <p className="public-error" role="alert">{error}</p>}<div className="public-scan-help"><p>Having trouble scanning?</p><small>Ask a collector at the booth for assistance.</small><details><summary>Demo testing</summary><p>For local testing, use the sample payload below. This does not join a real queue.</p><form onSubmit={e => { e.preventDefault(); accept(code) }}><label htmlFor="demo-booth">Demo booth code</label><input id="demo-booth" value={code} onChange={e => setCode(e.target.value)} placeholder="APCYCLE:BOOTH:A"/><button className="public-btn public-btn-outline public-wide" type="submit">Test code</button></form><button className="public-btn public-btn-outline public-wide" onClick={() => accept('APCYCLE:BOOTH:A')}>Simulate scan</button></details></div></section></main>
}
function QueueTicket({ booth, onLeave, onHome }: { booth: PublicBooth; onLeave: () => void; onHome: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return <main className="public-queue-main"><button className="public-back" onClick={onHome}>‹ Back to home</button><section className="public-queue-card public-ticket"><span className="public-success-badge"><Check size={14}/> You joined the queue</span><h1>Your queue ticket</h1><p className="public-subtitle">{booth.name}</p><div className="public-ticket-number"><span>YOUR QUEUE NUMBER</span><strong>#06</strong><small>Guest ticket · Booth {booth.id}</small></div><div className="public-ticket-metrics"><div><strong>5</strong><small>People ahead</small></div><div><strong>~15 min</strong><small>Estimated wait</small></div></div><div className="public-waiting"><strong>Please stay near the booth.</strong><p>Keep this page open to view your queue status. A collector will call your number.</p></div><p className="public-camera-hint">Demo ticket — sample queue data, not live.</p><button className="public-btn public-btn-outline public-wide" onClick={() => setConfirm(true)}>Leave queue</button></section><Modal open={confirm} title="Leave the queue?" onClose={() => setConfirm(false)} actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>Stay in queue</Button><Button variant="danger" onClick={onLeave}>Leave queue</Button></>}><p>Your demo queue ticket will be removed.</p></Modal></main>
}
export function PublicPages({ view, booth, onHome, onLogin, onScanner, onJoin, onLeave }: { view: PublicView; booth: PublicBooth | null; onHome: () => void; onLogin: () => void; onScanner: () => void; onJoin: (b: PublicBooth) => void; onLeave: () => void }) {
  return <div className="public-site"><PublicTopbar landing={view === 'landing'} onHome={onHome} onLogin={onLogin} onJoin={onScanner}/>{view === 'scanner' ? <Scanner onJoin={onJoin} onHome={onHome}/> : view === 'ticket' && booth ? <QueueTicket booth={booth} onLeave={onLeave} onHome={onHome}/> : <Landing/>}<PublicFooter/></div>
}
