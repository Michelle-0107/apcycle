import { useState, useEffect, useRef } from 'react'
import { AlertCircle, Camera } from 'lucide-react'
import { CenteredModal } from '@/shared/components/CenteredModal'

export function SegmentedCodeInput({
  value,
  onChange,
  length = 4,
  disabled = false,
  required = false,
  inputMode = 'text',
  labelPrefix = 'Code character',
}: {
  value: string[]
  onChange: (next: string[]) => void
  length?: number
  disabled?: boolean
  required?: boolean
  inputMode?: 'text' | 'numeric'
  labelPrefix?: string
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const sanitize = (raw: string) =>
    raw.toUpperCase().replace(inputMode === 'numeric' ? /[^0-9]/g : /[^A-Z0-9]/g, '')

  const focusBox = (index: number) => {
    refs.current[Math.max(0, Math.min(length - 1, index))]?.focus()
  }

  return (
    <div className="flex items-center gap-2">
      {Array.from({ length }, (_, i) => {
        const char = value[i] ?? ''
        return (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="text"
            inputMode={inputMode}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`${labelPrefix} ${i + 1}`}
            value={char}
            required={required}
            disabled={disabled}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const cleaned = sanitize(e.target.value)
              const next = Array.from({ length }, (_, idx) => value[idx] ?? '')
              if (!cleaned) {
                next[i] = ''
                onChange(next)
                return
              }
              if (cleaned.length === 1) {
                next[i] = cleaned
                onChange(next)
                if (i < length - 1) focusBox(i + 1)
                return
              }
              if (cleaned.length === 2 && char) {
                next[i] = cleaned[0] === char ? cleaned[1] : cleaned[0]
                onChange(next)
                if (i < length - 1) focusBox(i + 1)
                return
              }
              const start = cleaned.length >= length ? 0 : i
              const distributed = Array.from({ length }, (_, idx) => {
                if (idx < start) return value[idx] ?? ''
                const offset = idx - start
                return offset < cleaned.length ? cleaned[offset] : ''
              })
              onChange(distributed)
              focusBox(Math.min(length - 1, start + cleaned.length))
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace') {
                e.preventDefault()
                const next = Array.from({ length }, (_, idx) => value[idx] ?? '')
                if (char) {
                  next[i] = ''
                  onChange(next)
                } else if (i > 0) {
                  next[i - 1] = ''
                  onChange(next)
                  focusBox(i - 1)
                }
                return
              }
              if (e.key === 'Delete') {
                e.preventDefault()
                if (char) {
                  const next = Array.from({ length }, (_, idx) => value[idx] ?? '')
                  next[i] = ''
                  onChange(next)
                }
                return
              }
              if (e.key === 'ArrowLeft' && i > 0) {
                e.preventDefault()
                focusBox(i - 1)
              } else if (e.key === 'ArrowRight' && i < length - 1) {
                e.preventDefault()
                focusBox(i + 1)
              }
            }}
            onPaste={(e) => {
              e.preventDefault()
              const cleaned = sanitize(e.clipboardData.getData('text'))
              if (!cleaned) return
              const start = cleaned.length >= length ? 0 : i
              const distributed = Array.from({ length }, (_, idx) => {
                if (idx < start) return value[idx] ?? ''
                const offset = idx - start
                return offset < cleaned.length ? cleaned[offset] : ''
              })
              onChange(distributed)
              focusBox(Math.min(length - 1, start + cleaned.length))
            }}
            className="w-12 h-12 min-w-[44px] min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] text-center text-[20px] font-extrabold text-[#0F172A] uppercase tabular-nums focus:bg-white focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-700/20 disabled:opacity-50"
          />
        )
      })}
    </div>
  )
}

function extractBoothCode(raw: string): string {
  const trimmed = raw.trim()
  try {
    const param = new URL(trimmed).searchParams.get('code')
    if (param) return param.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
  } catch {
    // Non-URL payload: fall back to direct alphanumeric extraction
  }
  return trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)
}

export function QrScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean
  onClose: () => void
  onDetected: (code: string) => void
}) {
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'error'>('starting')
  const [error, setError] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const handledRef = useRef(false)
  const onCloseRef = useRef(onClose)
  const onDetectedRef = useRef(onDetected)
  onCloseRef.current = onClose
  onDetectedRef.current = onDetected

  const releaseTracks = () => {
    const active = streamRef.current
    if (active) {
      active.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
  }

  useEffect(() => {
    if (!open) {
      handledRef.current = false
      releaseTracks()
      return
    }
    handledRef.current = false
    setError('')
    setCameraState('starting')
    let gone = false
    let fired = false
    let timer: number | undefined

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera unavailable')
        }
        const { default: decode } = await import('jsqr')
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        })
        if (gone) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = media
        const el = videoRef.current
        if (!el) {
          releaseTracks()
          return
        }
        el.srcObject = media
        await el.play()
        if (gone) {
          releaseTracks()
          return
        }
        setCameraState('ready')
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) {
          throw new Error('Canvas unavailable')
        }
        timer = window.setInterval(() => {
          if (gone || fired || handledRef.current || !el.videoWidth) return
          canvas.width = el.videoWidth
          canvas.height = el.videoHeight
          ctx.drawImage(el, 0, 0)
          const result = decode(
            ctx.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height,
          )
          if (result) {
            const cleaned = extractBoothCode(result.data)
            if (cleaned.length === 4 && !fired && !handledRef.current) {
              fired = true
              handledRef.current = true
              gone = true
              if (timer !== undefined) clearInterval(timer)
              releaseTracks()
              onCloseRef.current()
              onDetectedRef.current(cleaned)
            }
          }
        }, 250)
      } catch {
        if (!gone) {
          releaseTracks()
          setCameraState('error')
          setError(
            'Camera access was denied or is unavailable. Close this window to enter the 4-character booth code manually.',
          )
        }
      }
    }

    void start()
    return () => {
      gone = true
      if (timer !== undefined) clearInterval(timer)
      releaseTracks()
    }
  }, [open])

  if (!open) return null

  const handleClose = () => {
    releaseTracks()
    onClose()
  }

  return (
    <CenteredModal
      title="Scan Booth QR"
      maxWidthCls="sm:max-w-[440px]"
      maxHeightCls="max-h-[90dvh]"
      onRequestClose={handleClose}
    >
      <div className="space-y-3">
        {cameraState === 'error' ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-[13px] text-[#991B1B]"
          >
            <AlertCircle className="w-5 h-5 shrink-0 text-[#B91C1C] mt-0.5" aria-hidden="true" />
            <p className="m-0 leading-relaxed">{error}</p>
          </div>
        ) : (
          <>
            <div className="relative w-full aspect-[4/3] max-h-[300px] sm:max-h-[320px] overflow-hidden rounded-xl bg-[#0F172A]">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="relative w-44 h-44 sm:w-48 sm:h-48">
                  <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-white/90 rounded-tl-lg" />
                  <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-white/90 rounded-tr-lg" />
                  <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-white/90 rounded-bl-lg" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-white/90 rounded-br-lg" />
                </div>
              </div>
              {cameraState === 'starting' && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0F172A]/80 text-white/90 text-[13px] font-medium">
                  <Camera className="w-5 h-5 text-white/80" aria-hidden="true" />
                  <span>Starting camera…</span>
                </div>
              )}
            </div>
            <p className="m-0 text-center text-[12.5px] text-[#64748B]">
              Point your camera at the rotating booth QR code
            </p>
          </>
        )}
      </div>
    </CenteredModal>
  )
}
