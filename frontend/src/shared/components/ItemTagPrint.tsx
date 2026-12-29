import { CATEGORY_LABELS } from './formatLabels'
import { Printer, ShieldAlert, Boxes } from 'lucide-react'
import type { Category, SizeTier } from '@/types'
import { Button } from './Button'
import './print.css'

const SIZE_LABELS: Record<SizeTier, string> = {
  SMALL: 'Small',
  MEDIUM: 'Medium',
  LARGE: 'Large',
}

/**
 * Clean printable plain-text item tag.
 * STRICTLY NO item QR code or barcode per APCycle v3 requirements.
 */
export function ItemTagPrint({
  id,
  category,
  sizeTier,
  isHazardous,
  model,
  onPrint,
  showPrintButton = true,
}: {
  id: string
  category: Category
  sizeTier: SizeTier
  isHazardous: boolean
  model?: string
  onPrint?: () => void
  showPrintButton?: boolean
}) {
  const boxLabel = isHazardous ? 'Fireproof Box' : 'Normal Box'

  return (
    <div className="w-full max-w-[320px] space-y-3">
      <div
        className={`apc-print-label w-full max-w-[320px] rounded-xl border-2 bg-white p-5 font-sans text-[#0F172A] ${
          isHazardous ? 'border-red-600' : 'border-slate-900'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-300 pb-2.5">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-600">
            APCycle Item Tag
          </span>
        </div>

        <div className="py-3.5 text-center border-b border-dashed border-slate-300">
          <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
            Item ID
          </div>
          <div className="mt-1 font-mono text-[26px] font-extrabold tracking-wide text-[#0F172A] tabular-nums">
            {id}
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12.5px]">
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Category
            </dt>
            <dd className="mt-0.5 font-bold text-[#0F172A]">{CATEGORY_LABELS[category]}</dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              Size Tier
            </dt>
            <dd className="mt-0.5 font-bold text-[#0F172A]">{SIZE_LABELS[sizeTier] ?? sizeTier}</dd>
          </div>
          {model && (
            <div className="col-span-2">
              <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
                Model / Description
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-700 truncate">{model}</dd>
            </div>
          )}
        </dl>

        <div
          className={`mt-4 flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-extrabold uppercase tracking-wide ${
            isHazardous
              ? 'border-red-300 bg-red-50 text-red-800'
              : 'border-slate-300 bg-slate-100 text-slate-900'
          }`}
        >
          {isHazardous ? (
            <ShieldAlert className="w-4 h-4 shrink-0" />
          ) : (
            <Boxes className="w-4 h-4 shrink-0" />
          )}
          <span>{boxLabel}</span>
        </div>
      </div>

      {showPrintButton && (
        <Button
          type="button"
          variant="secondary"
          className="print:hidden"
          onClick={() => {
            window.print()
            onPrint?.()
          }}
        >
          <Printer className="w-4 h-4" />
          Print Tag
        </Button>
      )}
    </div>
  )
}
