import { QRCodeSVG } from 'qrcode.react'

export function QrCodeDisplay({
  value,
  size = 200,
  label,
  sublabel,
  code,
  className = '',
}: {
  value: string
  size?: number
  label?: string
  sublabel?: string
  code?: string
  className?: string
}) {
  return (
    <div
      className={`inline-flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}
    >
      <div className="rounded-lg border border-slate-100 bg-white p-2">
        <QRCodeSVG
          value={value || 'APCYCLE'}
          size={size}
          level="M"
          includeMargin={false}
          bgColor="#FFFFFF"
          fgColor="#0F172A"
          aria-label={label ?? `QR code for ${value}`}
        />
      </div>
      {code && (
        <div className="text-center">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Short Code
          </div>
          <div className="font-mono text-2xl font-extrabold tracking-[0.22em] text-[#0F172A] tabular-nums">
            {code}
          </div>
        </div>
      )}
      {(label || sublabel) && (
        <div className="text-center">
          {label && <div className="text-[13px] font-bold text-[#0F172A]">{label}</div>}
          {sublabel && <div className="mt-0.5 text-[12px] text-[#64748B]">{sublabel}</div>}
        </div>
      )}
    </div>
  )
}
