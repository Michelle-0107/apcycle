export const imageTypes = ['image/jpeg', 'image/png', 'image/webp']
export function validPhoto(value: string) {
  if (!/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i.test(value)) return false
  try {
    const bytes = atob(value.split(',')[1])
    return (
      bytes.length < 500000 &&
      (bytes.startsWith('\xff\xd8\xff') ||
        bytes.startsWith('\x89PNG') ||
        bytes.slice(8, 12) === 'WEBP')
    )
  } catch {
    return false
  }
}
export async function compressImage(file: File) {
  if (!file || !imageTypes.includes(file.type)) throw Error('Choose a JPEG, PNG or WebP image.')
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    for (
      let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      scale > 0;
      scale *= 0.75
    ) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const url = canvas.toDataURL('image/jpeg', 0.82)
      if (validPhoto(url)) return url
      if (canvas.width === 1 && canvas.height === 1) break
    }
    throw Error('Could not compress photo below 500 KB.')
  } finally {
    bitmap.close()
  }
}

export function simulateCameraPhoto(label: string, sublabel = 'APCycle Capture'): string {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const ctx = canvas.getContext('2d')!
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
  ctx.fillText('Verified < 500 KB · ' + new Date().toLocaleTimeString('en-GB', { hour12: false }) + ' MYT', 236, 240)
  return canvas.toDataURL('image/jpeg', 0.85)
}
