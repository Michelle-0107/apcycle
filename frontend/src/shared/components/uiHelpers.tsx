import { humanizeUiEnums } from './formatLabels'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Image as ImageIcon, RotateCcw, ShieldCheck, X } from 'lucide-react'

export type Tone = 'stage' | 'slate' | 'blue' | 'indigo' | 'amber' | 'emerald' | 'red'

export const TONE_CLASSES: Record<Tone, string> = {
  stage: 'bg-slate-100/90 text-slate-700 border-slate-200/80',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
  blue: 'bg-blue-50 text-[#1D4ED8] border-blue-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  red: 'bg-red-50 text-[#B91C1C] border-red-200',
}

export function APCycleLogo({ size = 36 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-[8px] bg-white overflow-hidden flex items-center justify-center shrink-0 shadow-sm"
    >
      <img
        src={import.meta.env.BASE_URL + 'images/apcycle-logo.png'}
        alt="APCycle"
        className="w-full h-full object-contain rounded-[8px]"
      />
    </div>
  )
}

let scrollLocks = 0
let restoreScrollStyles: (() => void) | undefined

function lockDocumentScroll() {
  if (scrollLocks === 0) {
    const root = document.documentElement
    const { overflowY, scrollbarGutter } = root.style
    // Reserve only an existing scrollbar. A new gutter would shift short pages.
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable'
    root.style.overflowY = 'clip'
    restoreScrollStyles = () => {
      root.style.overflowY = overflowY
      root.style.scrollbarGutter = scrollbarGutter
    }
  }
  scrollLocks++
  return () => {
    if (--scrollLocks === 0) {
      restoreScrollStyles?.()
      restoreScrollStyles = undefined
    }
  }
}

export function useDocumentScrollLock(active = true, media?: string) {
  useLayoutEffect(() => {
    if (!active) return
    if (!media) return lockDocumentScroll()

    const query = window.matchMedia(media)
    let release: (() => void) | undefined
    const sync = () => {
      release?.()
      release = query.matches ? lockDocumentScroll() : undefined
    }
    sync()
    query.addEventListener('change', sync)
    return () => {
      query.removeEventListener('change', sync)
      release?.()
    }
  }, [active, media])
}

const focusLayers: HTMLElement[] = []

export function useDialogFocus(ref: RefObject<HTMLElement | null>, onEscape?: () => void, active = true) {
  useDocumentScrollLock(active)
  const onEscapeRef = useRef(onEscape)
  useLayoutEffect(() => {
    onEscapeRef.current = onEscape
  })

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!active || !dialog) return undefined
    focusLayers.push(dialog)
    const trigger = document.activeElement as HTMLElement | null
    const controls = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, summary, [tabindex="0"]',
        ),
      ).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0)
    const focus = (el?: HTMLElement | null) => el?.focus({ preventScroll: true })
    const preferred = dialog.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)')
    focus(
      preferred && preferred.getClientRects().length > 0
        ? preferred
        : controls()[0] || dialog,
    )

    function onKeyDown(e: KeyboardEvent) {
      if (focusLayers[focusLayers.length - 1] !== dialog) return
      if (e.key === 'Escape' && onEscapeRef.current && !e.defaultPrevented) {
        e.preventDefault()
        e.stopPropagation()
        onEscapeRef.current()
        return
      }
      if (e.key !== 'Tab' || e.defaultPrevented) return
      const list = controls()
      const index = list.indexOf(document.activeElement as HTMLElement)
      if (index < 0 || (e.shiftKey ? index === 0 : index === list.length - 1)) {
        e.preventDefault()
        ;(list[e.shiftKey ? list.length - 1 : 0] || dialog).focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      const i = focusLayers.indexOf(dialog)
      if (i >= 0) focusLayers.splice(i, 1)
      document.removeEventListener('keydown', onKeyDown)
      if (trigger?.isConnected) focus(trigger)
    }
  }, [ref, active])
}

export function guardNumberKey(e: ReactKeyboardEvent<HTMLInputElement>) {
  if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault()
}

export function openFromRow(event: MouseEvent<HTMLElement>, open: () => void) {
  event.currentTarget.querySelector<HTMLElement>('[data-row-action]')?.focus({ preventScroll: true })
  open()
}

const categoryPaths: Record<string, string> = {
  Laptop: 'M4 17V5h16v12M2 17h20l-2 2H4z',
  Phone: 'M7 2h10v20H7zM11 18h2M11 5h2',
  Battery: 'M2 6h18v12H2zM22 10v4M6 12h4m-2-2v4m5-2h3',
  Monitor: 'M2 4h20v13H2zM12 17v3m-5 0h10',
  Peripheral: 'M2 6h20v12H2zM5 10h.2m3.3 0h.2m3.3 0h.2m3.3 0h.2m3.3 0h.2M8 14h8',
  Charger: 'M6 2v4m5-4v4M4 6h9v3a4.5 4.5 0 0 1-9 0zM8.5 14v3a5 5 0 0 0 10 0v-4M17 9h3v4h-3z',
  Audio: 'M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v7H5a2 2 0 0 1-2-2zM21 13h-4v7h2a2 2 0 0 0 2-2z',
  Desktop: 'M2 5h12v11H2zM8 16v3M5 19h6M17 3h5v17h-5zM19 7h1m-1 9h1',
  'E-Waste': 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
}

export function ItemPhoto({
  imageUrl,
  alt,
  size = 'md',
  onClick,
  wide = false,
}: {
  imageUrl?: string | null
  alt: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  onClick?: () => void
  wide?: boolean
}) {
  const sizes = {
    xs: 'w-8 h-8 rounded-md',
    sm: 'w-10 h-10 rounded-lg',
    md: 'w-12 h-12 rounded-lg',
    lg: wide
      ? 'w-full h-[168px] rounded-lg'
      : 'w-full sm:w-[132px] h-[148px] sm:h-[132px] rounded-lg',
  }
  const src = imageUrl?.trim()
  const clickable = Boolean(src && onClick)
  const cls = `flex flex-col items-center justify-center gap-2 shrink-0 overflow-hidden bg-slate-100 border border-slate-200/90 text-slate-400 ${sizes[size]} ${
    clickable ? 'cursor-zoom-in hover:border-slate-400 transition-colors' : ''
  }`

  const content = src ? (
    <img
      src={src}
      alt={alt}
      className={size === 'lg' ? 'w-full h-full object-contain bg-[#edf1f4]' : 'w-full h-full object-cover'}
    />
  ) : (
    <>
      <ImageIcon className={size === 'lg' ? 'w-8 h-8' : size === 'xs' ? 'w-4 h-4' : 'w-5 h-5'} />
      {size === 'lg' && <span className="text-[12px] font-medium text-slate-500">Item Photo</span>}
    </>
  )

  if (clickable) {
    return (
      <button type="button" onClick={onClick} aria-label={'Preview photo of ' + alt} className={cls}>
        {content}
      </button>
    )
  }
  return <span className={cls}>{content}</span>
}

export function ItemThumbnail({
  item,
  size = 'sm',
}: {
  item: { model: string; category?: string; photo?: string; imageUrl?: string }
  size?: 'xs' | 'sm' | 'md' | 'lg'
}) {
  const src = item.imageUrl || item.photo
  if (src) return <ItemPhoto imageUrl={src} alt={item.model} size={size} />
  const category = humanizeUiEnums(item.category ?? 'E-Waste').split(' / ')[0]
  return (
    <span
      className="w-8 h-8 shrink-0 rounded-md bg-slate-100 text-slate-600 grid place-items-center"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        width="19"
        height="19"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={categoryPaths[category] || categoryPaths['E-Waste']} />
      </svg>
    </span>
  )
}

export function DrawerConfirmLayer({
  title,
  subtitle,
  tone = 'slate',
  body,
  cancelLabel = 'Cancel',
  confirmLabel = 'Confirm',
  confirmDisabled = false,
  onCancel,
  onConfirm,
}: {
  title: string
  subtitle?: string
  tone?: 'emerald' | 'amber' | 'indigo' | 'danger' | 'slate'
  body?: ReactNode
  cancelLabel?: string
  confirmLabel?: string
  confirmDisabled?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const layer = useRef<HTMLDivElement>(null)
  useDialogFocus(layer, onCancel)

  const iconCls = {
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    amber: 'bg-amber-50 border-amber-200 text-amber-700',
    indigo: 'bg-indigo-50 border-indigo-200 text-indigo-700',
    danger: 'bg-red-50 border-red-200 text-[#B91C1C]',
    slate: 'bg-amber-50 border-amber-200 text-amber-600',
  }[tone]

  const btnCls = {
    emerald: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    amber: 'bg-amber-600 hover:bg-amber-700 text-white',
    indigo: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    danger: 'bg-[#B91C1C] hover:bg-red-800 text-white',
    slate: 'bg-slate-900 hover:bg-slate-800 text-white',
  }[tone]

  const IconComp = tone === 'slate' ? RotateCcw : tone === 'danger' ? AlertTriangle : ShieldCheck

  return (
    <div
      ref={layer}
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className="absolute inset-0 z-30 bg-slate-900/40 flex items-center justify-center p-4 ap-fade-in"
    >
      <div className="w-full max-w-[400px] max-h-[92%] overflow-y-auto ap-scroll bg-white rounded-2xl border border-slate-200/90 shadow-2xl p-5 space-y-3.5 ap-pop-in">
        <div className="flex flex-col items-center text-center gap-1.5">
          <div className={`w-10 h-10 rounded-full border flex items-center justify-center ${iconCls}`}>
            <IconComp className="w-[18px] h-[18px]" />
          </div>
          <h4 className="text-[14.5px] font-bold text-[#0F172A]">{title}</h4>
          {subtitle && <p className="text-[12px] text-[#475569] leading-relaxed">{subtitle}</p>}
        </div>
        {body}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#334155] transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={onConfirm}
            className={`min-h-11 h-auto px-3.5 py-2.5 leading-snug lg:min-h-10 lg:py-2 rounded-lg text-[13px] font-semibold shadow-sm transition-colors disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed ${btnCls}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export function LightboxModal({
  media,
  onClose,
}: {
  media: { title: string; subtitle?: string; content: ReactNode }
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(false)
  useDialogFocus(ref)

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [onClose])

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={media.title}
      aria-modal="true"
      tabIndex={-1}
      className="apcycle-app fixed inset-0 z-[75] flex flex-col bg-slate-950/85 text-white ap-fade-in"
      onClick={(e) => e.stopPropagation()}
    >
      <header className="flex items-center gap-3 p-4 border-b border-white/15 bg-slate-950/50">
        <div className="flex-1 min-w-0">
          <h2 className="font-bold text-[15px] text-white">{media.title}</h2>
          {media.subtitle && (
            <p className="text-slate-300 truncate text-[12px]">{media.subtitle}</p>
          )}
        </div>
        <button
          type="button"
          aria-pressed={zoom}
          className="h-9 px-3 rounded-md text-[13px] border border-white/40 text-white hover:bg-white/10 transition-colors"
          onClick={() => setZoom((v) => !v)}
        >
          {zoom ? 'Fit' : 'Zoom'}
        </button>
        <button
          type="button"
          aria-label="Close preview"
          onClick={onClose}
          className="w-9 h-9 grid place-items-center rounded-md text-white hover:bg-white/10 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </header>
      <div
        key={String(zoom)}
        className="[container-type:size] flex-1 min-h-0 overflow-auto overscroll-contain flex p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <div className={`m-auto shrink-0 ${zoom ? 'w-[200%] max-w-[2200px]' : 'ap-fit w-full max-w-[1080px]'}`}>
          {media.content}
        </div>
      </div>
    </div>,
    document.body,
  )
}
