import { hybridDemo } from './dataMode'
import { authoritativeNow } from '@/lib/authoritativeClock'
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_EVIDENCE_BYTES = 500000
const MIN_EVIDENCE_DIMENSION = 1280
export const MAX_EVIDENCE_DIMENSION = 1600

function readU16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1]
}

function readU16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8)
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  )
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  )
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let out = ''
  for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i])
  return out
}

export function readImageDimensions(
  bytes: Uint8Array,
  mime: string,
): { width: number; height: number } | null {
  if (!bytes.length || bytes.length >= MAX_EVIDENCE_BYTES) return null

  if (mime === 'image/png') {
    if (
      bytes.length < 33 ||
      bytes[0] !== 0x89 ||
      bytes[1] !== 0x50 ||
      bytes[2] !== 0x4e ||
      bytes[3] !== 0x47 ||
      bytes[4] !== 0x0d ||
      bytes[5] !== 0x0a ||
      bytes[6] !== 0x1a ||
      bytes[7] !== 0x0a
    ) {
      return null
    }
    if (readU32BE(bytes, 8) !== 13 || ascii(bytes, 12, 16) !== 'IHDR') return null
    const width = readU32BE(bytes, 16)
    const height = readU32BE(bytes, 20)
    if (!width || !height) return null
    let offset = 8
    let sawIend = false
    let hasData = false
    while (offset + 12 <= bytes.length) {
      const len = readU32BE(bytes, offset)
      const type = ascii(bytes, offset + 4, offset + 8)
      const next = offset + 12 + len
      if (next > bytes.length) return null
      offset = next
      if (type === 'IDAT' && len > 0) hasData = true
      if (type === 'IEND') {
        if (len !== 0 || offset !== bytes.length) return null
        sawIend = true
        break
      }
    }
    return sawIend && hasData ? { width, height } : null
  }

  if (mime === 'image/jpeg') {
    if (bytes.length < 20 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return null
    }
    let pos = 2
    let width = 0
    let height = 0
    let sawSof = false
    let sawScan = false
    while (pos < bytes.length) {
      if (bytes[pos] !== 0xff) return null
      while (pos < bytes.length && bytes[pos] === 0xff) pos++
      if (pos >= bytes.length) return null
      const marker = bytes[pos++]
      if (marker === 0xd9) {
        break
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
      if (pos + 2 > bytes.length) return null
      const segLen = readU16BE(bytes, pos)
      if (segLen < 2 || pos + segLen > bytes.length) return null
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (segLen < 8) return null
        height = readU16BE(bytes, pos + 3)
        width = readU16BE(bytes, pos + 5)
        sawSof = true
      }
      if (marker === 0xda) {
        sawScan = true
        break
      }
      pos += segLen
    }
    let end = bytes.length - 1
    while (end > 1 && bytes[end] === 0x00) end--
    const hasEoi = end >= 1 && bytes[end - 1] === 0xff && bytes[end] === 0xd9
    return sawSof && sawScan && hasEoi && width > 0 && height > 0 ? { width, height } : null
  }

  if (mime === 'image/webp') {
    if (bytes.length < 26 || ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 12) !== 'WEBP') {
      return null
    }
    const riffSize = readU32LE(bytes, 4)
    if (riffSize < 12 || riffSize + 8 > bytes.length) return null
    const chunkType = ascii(bytes, 12, 16)
    const chunkSize = readU32LE(bytes, 16)
    if (20 + chunkSize > bytes.length) return null
    if (chunkType === 'VP8 ') {
      if (
        chunkSize < 10 ||
        bytes.length < 30 ||
        bytes[23] !== 0x9d ||
        bytes[24] !== 0x01 ||
        bytes[25] !== 0x2a
      ) {
        return null
      }
      const width = readU16LE(bytes, 26) & 0x3fff
      const height = readU16LE(bytes, 28) & 0x3fff
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (chunkType === 'VP8L') {
      if (chunkSize < 5 || bytes.length < 25 || bytes[20] !== 0x2f) return null
      const bits = readU32LE(bytes, 21)
      const width = (bits & 0x3fff) + 1
      const height = ((bits >>> 14) & 0x3fff) + 1
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (chunkType === 'VP8X') {
      if (chunkSize < 10 || bytes.length < 30) return null
      const width = (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)) + 1
      const height = (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)) + 1
      return width > 0 && height > 0 ? { width, height } : null
    }
  }

  return null
}

export function validPhoto(value: string) {
  if (typeof value !== 'string') return false
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/]+={0,2})$/i.exec(value)
  if (!match) return false
  const mime = match[1].toLowerCase()
  const b64 = match[2]
  if (b64.length % 4 !== 0) return false
  try {
    const raw = atob(b64)
    if (!raw.length || raw.length >= MAX_EVIDENCE_BYTES) return false
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    const dims = readImageDimensions(bytes, mime)
    return Boolean(
      dims &&
        dims.width >= 1 &&
        dims.height >= 1 &&
        Math.max(dims.width, dims.height) >= MIN_EVIDENCE_DIMENSION &&
        Math.max(dims.width, dims.height) <= MAX_EVIDENCE_DIMENSION,
    )
  } catch {
    return false
  }
}

export async function evidenceDataUrl(file: Blob) {
  if (
    !(file instanceof Blob) ||
    !imageTypes.includes(file.type) ||
    !file.size ||
    file.size >= MAX_EVIDENCE_BYTES
  )
    return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  const dims = readImageDimensions(bytes, file.type)
  if (
    !dims ||
    dims.width < 1 ||
    dims.height < 1 ||
    Math.max(dims.width, dims.height) < MIN_EVIDENCE_DIMENSION ||
    Math.max(dims.width, dims.height) > MAX_EVIDENCE_DIMENSION
  ) {
    return null
  }
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      const edge = Math.max(bitmap.width, bitmap.height)
      bitmap.close()
      if (edge !== Math.max(dims.width, dims.height)) return null
    } catch {
      return null
    }
  }
  let raw = ''
  for (let p = 0; p < bytes.length; p += 8192)
    raw += String.fromCharCode(...bytes.subarray(p, p + 8192))
  const url = 'data:' + file.type + ';base64,' + btoa(raw)
  return validPhoto(url) ? url : null
}

export async function compressImage(file: File): Promise<Blob> {
  if (!file || !imageTypes.includes(file.type)) throw Error('Choose a JPEG, PNG or WebP image.')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width < 1 || bitmap.height < 1) throw Error('Invalid image dimensions.')
    const canvas = document.createElement('canvas')
    const max = Math.max(bitmap.width, bitmap.height)
    if (max < MIN_EVIDENCE_DIMENSION) throw Error('Choose a photo at least 1280 pixels on its longest side.')
    if (max <= MAX_EVIDENCE_DIMENSION && (await evidenceDataUrl(file))) return file
    const floor = MIN_EVIDENCE_DIMENSION
    for (let size = Math.min(max, MAX_EVIDENCE_DIMENSION); ; size = Math.max(floor, size - 160)) {
      const scale = size / max
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const q of [0.85, 0.75, 0.65, 0.55, 0.5]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/jpeg', q),
        )
        if (blob && blob.size > 0 && blob.size < MAX_EVIDENCE_BYTES && (await evidenceDataUrl(blob)))
          return blob
      }
      if (size === floor) break
    }
    throw Error('Could not compress photo below 500 KB.')
  } finally {
    bitmap.close()
  }
}

export function simulateCameraPhoto(label: string, sublabel = 'APCycle Capture'): string {
  if (import.meta.env.VITE_DATA_MODE === 'api' ||
      (import.meta.env.VITE_DATA_MODE === 'hybrid' && !hybridDemo))
    throw Error('Camera simulation is demo only.')
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  const grad = ctx.createLinearGradient(0, 0, 640, 360)
  grad.addColorStop(0, '#EFF6FF')
  grad.addColorStop(1, '#DBEAFE')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 640, 360)
  ctx.strokeStyle = '#93C5FD'
  ctx.lineWidth = 3
  ctx.strokeRect(20, 20, 600, 320)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(36, 36, 568, 288)
  ctx.fillStyle = '#DBEAFE'
  ctx.fillRect(64, 110, 140, 140)
  ctx.fillStyle = '#1D4ED8'
  ctx.fillRect(88, 140, 92, 16)
  ctx.fillStyle = '#60A5FA'
  ctx.fillRect(88, 170, 68, 12)
  ctx.fillStyle = '#88A5FA'
  ctx.fillRect(88, 194, 80, 12)
  ctx.fillStyle = '#0F172A'
  ctx.font = 'bold 22px system-ui, sans-serif'
  ctx.fillText('EVIDENCE CAPTURE', 236, 145)
  ctx.fillStyle = '#1D4ED8'
  ctx.font = 'bold 17px system-ui, sans-serif'
  ctx.fillText(label.slice(0, 36), 236, 178)
  ctx.fillStyle = '#475569'
  ctx.font = '14px system-ui, sans-serif'
  ctx.fillText(sublabel.slice(0, 44), 236, 208)
  ctx.fillStyle = '#047857'
  ctx.font = 'bold 13px system-ui, sans-serif'
  ctx.fillText(
    'Verified < 500 KB · ' + new Date(authoritativeNow()).toLocaleTimeString('en-GB', { hour12: false, timeZone: 'Asia/Kuala_Lumpur' }) + ' MYT',
    236,
    240,
  )
  return canvas.toDataURL('image/jpeg', 0.85)
}
