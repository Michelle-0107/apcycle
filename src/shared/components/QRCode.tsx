import { useMemo, useState } from 'react'
import {
  Download,
  Printer,
  ShieldCheck,
} from 'lucide-react'
import { Button } from './Button'

export function QRArt({ value = 'APCYCLE:TP089491' }: { value?: string }) {
  // Looks like a real 25×25 (version 2) QR: finder eyes, separators, timing lines,
  // alignment pattern and quiet zone. Data modules are a stable hash of `value`.
  const N = 25
  const modules = useMemo(() => {
    let seed = 2166136261
    for (const ch of value) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619)
    const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 1000) / 1000 }
    const grid: boolean[][] = Array.from({ length: N }, () => Array.from({ length: N }, () => rand() < 0.48))
    const reserved: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false))
    const finder = (ox: number, oy: number) => {
      for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
        const gx = ox + x, gy = oy + y
        if (gx < 0 || gy < 0 || gx >= N || gy >= N) continue
        const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3))
        grid[gy][gx] = x >= 0 && x <= 6 && y >= 0 && y <= 6 && ring !== 2
        reserved[gy][gx] = true
      }
    }
    finder(0, 0); finder(N - 7, 0); finder(0, N - 7)
    for (let k = 8; k < N - 8; k++) { grid[6][k] = k % 2 === 0; grid[k][6] = k % 2 === 0; reserved[6][k] = reserved[k][6] = true }
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const ring = Math.max(Math.abs(x), Math.abs(y))
      grid[18 + y][18 + x] = ring !== 1
    }
    grid[N - 8][8] = true
    return grid
  }, [value])
  const quiet = 2
  const size = N + quiet * 2
  let d = ''
  modules.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + quiet} ${y + quiet}h1v1h-1z` }))
  return <svg className="qr-art block w-full h-full gap-0" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="QR code">
    <rect width={size} height={size} fill="#fff" />
    <path d={d} fill="#0F172A" />
  </svg>
}

export function QRDisplay({ code = 'APC-TP089491-24' }: { code?: string }) {
  const [toast, setToast] = useState('')
  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }
  return (
    <div className="qr-display py-[15px] px-[22px] pb-[19px] text-center flex items-center flex-col [&>strong]:text-[14px] [&>strong]:tracking-[.7px] [&>span]:text-[var(--muted)] [&>span]:text-[14px] [&>span]:mt-[5px] [&>span]:mb-[13px]">
      <div className="qr-frame w-[154px] h-[154px] border border-[var(--border)] rounded-[10px] p-[13px] bg-[#fff] mb-[10px]"><QRArt /></div>
      <strong>{code}</strong>
      <span>Use this code at any APCycle drop-off point</span>
      <div className="qr-actions flex gap-[7px]">
        <Button variant="secondary" size="sm" icon={<Download size={16} />} onClick={() => notify('QR code saved to your device')}>Download</Button>
        <Button variant="ghost" size="sm" icon={<Printer size={16} />} onClick={() => notify('Print dialog opened')}>Print</Button>
      </div>
      {toast && <div className="toast fixed z-[150] right-[25px] bottom-6 min-w-[240px] min-h-[46px] pl-[14px] pr-[10px] rounded-[9px] shadow-[var(--shadow-lg)] text-[#fff] flex justify-between items-center animate-[toast-in_.25s_ease] max-[767px]:bottom-[78px] max-[767px]:left-4 max-[767px]:right-4 [&>span]:flex [&>span]:items-center [&>span]:gap-[9px] [&>span]:text-[14px]"><span><ShieldCheck size={18} />{toast}</span></div>}
    </div>
  )
}
