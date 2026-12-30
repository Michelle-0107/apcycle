import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { FlaskConical, X } from 'lucide-react'
import { hybridDemo, switchHybridMode } from '@/lib/dataMode'
import type { Account } from '@/types'
import { DemoResetFooter, DemoScenarioControls, useDemoSelection } from './DemoScenarioControls'

const positionKey = 'apcycle.hybrid.fabPos'
const size = 48
type Point = { x: number; y: number }

function savedPosition(): Point | null {
  try {
    const point = JSON.parse(localStorage.getItem(positionKey) ?? 'null')
    if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) return point
  } catch {
    // Storage can be unavailable or contain an older position format.
  }
  return null
}

function clamp(value: number, max: number) {
  return Math.max(0, Math.min(value, max))
}

function apiHost() {
  try {
    return new URL(import.meta.env.VITE_API_BASE_URL?.trim() || '/', location.origin).host
  } catch {
    return 'Invalid API address'
  }
}

export function HybridModeSwitch({ account, onScenarioChange, retry }: {
  account?: Pick<Account, 'id' | 'role'>
  onScenarioChange: () => void
  retry?: () => void
}) {
  const selection = useDemoSelection(account?.id, onScenarioChange)
  const bounds = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ id: number; start: Point; origin: Point; moved: boolean } | null>(null)
  const [position, setPosition] = useState(savedPosition)
  const [{ width, height }, setArea] = useState({ width: 0, height: 0 })
  const [open, setOpen] = useState(false)
  const failed = !!retry

  useLayoutEffect(() => {
    const element = bounds.current!
    const measure = () => setArea({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Retry callbacks can change identity without a new failure.
  useEffect(() => {
    if (failed) setOpen(true)
  }, [failed])

  useEffect(() => {
    if (!open) return
    const outside = (event: globalThis.PointerEvent) => {
      if (!bounds.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const x = clamp(position?.x ?? width - size - 4, width - size)
  const y = clamp(position?.y ?? height - size - 4, height - size)
  const cardWidth = Math.min(width, account ? 340 : 300)
  const left = clamp(x + size / 2 > width / 2 ? x + size - cardWidth : x, width - cardWidth)
  const above = y + size / 2 > height / 2
  const gap = 10
  const space = (above ? y : height - y - size) - gap

  function move(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    const dx = event.clientX - gesture.start.x
    const dy = event.clientY - gesture.start.y
    if (!gesture.moved && Math.hypot(dx, dy) < 6) return
    gesture.moved = true
    setOpen(false)
    const point = {
      x: clamp(gesture.origin.x + dx, width - size),
      y: clamp(gesture.origin.y + dy, height - size),
    }
    setPosition(point)
    return point
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    const point = event.type === 'pointerup' ? move(event) : undefined
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
    if (point) {
      try {
        localStorage.setItem(positionKey, JSON.stringify(point))
      } catch {
        // Keep the position for this page even if persistence is blocked.
      }
    } else if (gesture.moved) {
      setPosition(gesture.origin)
    } else if (event.type === 'pointerup') {
      setOpen(value => !value)
    }
  }

  const status = hybridDemo ? 'Demo ON' : 'Demo OFF'
  return (
    <div
      ref={bounds}
      className="pointer-events-none fixed z-[60] print:hidden left-[max(16px,env(safe-area-inset-left))] right-[max(16px,env(safe-area-inset-right))] top-[max(16px,env(safe-area-inset-top))] bottom-[calc(84px+env(safe-area-inset-bottom))] lg:bottom-[max(16px,env(safe-area-inset-bottom))]"
    >
      <button
        ref={trigger}
        type="button"
        aria-label={`Data source, ${status}${failed ? ', API unavailable' : ''}`}
        aria-expanded={open}
        aria-controls={open ? 'hybrid-source' : undefined}
        style={{ left: x, top: y }}
        className="pointer-events-auto absolute z-[60] grid size-12 touch-none select-none place-items-center rounded-full border border-solid border-white/25 bg-[#0F172A] text-white shadow-lg hover:bg-slate-800 active:cursor-grabbing"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || drag.current) return
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current = {
            id: event.pointerId, start: { x: event.clientX, y: event.clientY },
            origin: { x, y }, moved: false,
          }
        }}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onClick={(event) => {
          // Pointer activation is handled on release. Keep keyboard and assistive clicks.
          if (event.detail === 0) setOpen(value => !value)
        }}
      >
        <FlaskConical size={21} aria-hidden />
        <span className="absolute right-0 top-0 rounded-full bg-[#0F172A] p-0.5">
          <span className={failed ? 'block size-3 rounded-full bg-red-500 motion-safe:animate-pulse'
            : hybridDemo ? 'block size-3 rounded-full bg-emerald-400' : 'block size-3 rounded-full bg-blue-400'} />
        </span>
      </button>
      {open && (
        <section
          id="hybrid-source"
          aria-label="Data source"
          style={{ left, ...(above ? { bottom: height - y + gap } : { top: y + size + gap }),
            maxHeight: Math.max(0, space), width: cardWidth }}
          className="pointer-events-auto absolute z-[60] flex max-w-[calc(100vw-2rem)] flex-col overflow-y-auto overscroll-contain rounded-2xl border border-solid border-slate-200 bg-white text-sm text-slate-900 shadow-xl"
        >
          <div className="flex shrink-0 items-center justify-between px-4 pt-3">
            <strong className="text-base">Data source</strong>
            <button type="button" aria-label="Close data source" className="grid size-8 place-items-center rounded-full border-0 bg-slate-100 text-slate-700 hover:bg-slate-200"
              onClick={() => { setOpen(false); trigger.current?.focus() }}>
              <X size={16} />
            </button>
          </div>
          <div key={account?.id ?? 'compact'} className="min-h-16 overflow-y-auto overscroll-contain px-4 pb-4">
            <div className="mt-3 font-semibold">{status} · {hybridDemo ? 'Seeded Mock Data' : 'Live API'}</div>
            <div className="mt-1 text-xs text-slate-600 [overflow-wrap:anywhere]">API host · {apiHost()}</div>
            {retry && (
              <div className="mt-3 rounded-xl bg-red-50 p-3 text-red-800">
                <span role="status">API session unavailable</span>
                <button type="button" className="ml-2 border-0 bg-transparent font-semibold text-red-800 underline"
                  onClick={() => { setOpen(false); retry() }}>Retry</button>
              </div>
            )}
            <button type="button" role="switch" aria-label="Use demo data" aria-checked={hybridDemo}
              onClick={switchHybridMode}
              className="mt-4 flex min-h-11 w-full items-center justify-between rounded-xl border-0 bg-slate-100 px-3 font-semibold text-slate-900 hover:bg-slate-200">
              {failed ? 'Turn Demo ON' : 'Demo mode'}
              <span className={hybridDemo ? 'flex h-6 w-11 items-center justify-end rounded-full bg-emerald-600 px-1'
                : 'flex h-6 w-11 items-center rounded-full bg-slate-500 px-1'}>
                <span className="size-4 rounded-full bg-white shadow-sm" />
              </span>
            </button>
            {account && (
              <div className="mt-4 space-y-3 border-0 border-t border-solid border-slate-200 pt-4">
                <DemoScenarioControls role={account.role} selection={selection} />
              </div>
            )}
          </div>
          {account && (
            <div className="shrink-0 border-0 border-t border-solid border-slate-200 px-4 pb-3">
              <DemoResetFooter reset={selection.reset} />
            </div>
          )}
        </section>
      )}
    </div>
  )
}
