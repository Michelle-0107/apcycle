export const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
export function validPhoto(value: string) {
  if (
    typeof value !== 'string' ||
    !/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i.test(value)
  )
    return false
  try {
    const bytes = atob(value.split(',')[1])
    return (
      bytes.length < 500000 &&
      ((value.startsWith('data:image/jpeg;') && bytes.startsWith('\xff\xd8\xff')) ||
        (value.startsWith('data:image/png;') && bytes.startsWith('\x89PNG\r\n\x1a\n')) ||
        (value.startsWith('data:image/webp;') &&
          bytes.startsWith('RIFF') &&
          bytes.slice(8, 12) === 'WEBP'))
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
    file.size >= 500000
  )
    return null
  const bytes = new Uint8Array(await file.arrayBuffer())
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
    const canvas = document.createElement('canvas')
    const max = Math.max(bitmap.width, bitmap.height)
    if (max <= 1600 && (await evidenceDataUrl(file))) return file
    const floor = Math.min(max, 1280)
    for (let size = Math.min(max, 1600); ; size = Math.max(floor, size - 160)) {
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
        if (blob && blob.size > 0 && blob.size < 500000) return blob
      }
      if (size === floor) break
    }
    throw Error('Could not compress photo below 500 KB.')
  } finally {
    bitmap.close()
  }
}

export function simulateCameraPhoto(label: string, sublabel = 'APCycle Capture'): string {
  if (import.meta.env.VITE_DATA_MODE === 'api') throw Error('Camera simulation is demo only.')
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
    'Verified < 500 KB · ' + new Date().toLocaleTimeString('en-GB', { hour12: false }) + ' MYT',
    236,
    240,
  )
  return canvas.toDataURL('image/jpeg', 0.85)
}
