import { useState, useEffect, useRef } from 'react'
import { Action, field } from '@/shared/components/Controls'
export function CodeInput({ label, required = true,camera=false }: { label: string; required?: boolean;camera?:boolean }) {
  const [value, set] = useState(''),
    [scan, toggle] = useState(camera),
    [error, fail] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (!scan) return
    let gone = false,
      timer: number,
      stream: MediaStream | undefined
    async function start() {
      try {
        const { default: decode } = await import('jsqr')
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        })
        if (gone) {
          media.getTracks().forEach((t) => t.stop())
          return
        }
        stream = media
        const el = video.current!
        el.srcObject = stream
        await el.play()
        if (gone) return
        const canvas = document.createElement('canvas'),
          ctx = canvas.getContext('2d', { willReadFrequently: true })!
        timer = window.setInterval(() => {
          if (!el.videoWidth || gone) return
          canvas.width = el.videoWidth
          canvas.height = el.videoHeight
          ctx.drawImage(el, 0, 0)
          const result = decode(
            ctx.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height,
          )
          if (result) {
            set(result.data)
            toggle(false)
          }
        }, 250)
      } catch {
        if (!gone) {
          fail('Camera unavailable. Enter the code below.')
          toggle(false)
        }
      }
    }
    void start()
    return () => {
      gone = true
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [scan])
  return (
    <div className="grid gap-2">
      {scan && <video muted playsInline ref={video} className="w-full rounded-lg" />}
      {error}
      <label>
        {label}
        <input
          name="code"
          required={required}
          className={field}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <Action
        secondary
        onClick={() => {
          fail('')
          toggle(!scan)
        }}
      >
        {scan ? 'Stop camera' : 'Scan QR code'}
      </Action>
    </div>
  )
}
