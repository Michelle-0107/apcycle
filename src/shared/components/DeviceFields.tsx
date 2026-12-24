import { categories, type Device, type SizeTier, type Category } from '@/types'
import { form, field, str } from '@/shared/components/Controls'
export const SIZE_TIER_LABELS: Record<SizeTier, string> = {
  SMALL: 'Small · ≤ 10 × 10 cm',
  MEDIUM: 'Medium · ≤ 30 × 30 cm',
  LARGE: 'Large · > 30 × 30 cm',
}

export const SIZE_TIER_OPTIONS: { value: SizeTier; label: string }[] = [
  { value: 'SMALL', label: SIZE_TIER_LABELS.SMALL },
  { value: 'MEDIUM', label: SIZE_TIER_LABELS.MEDIUM },
  { value: 'LARGE', label: SIZE_TIER_LABELS.LARGE },
]

export function DeviceFields({ device, index = 0 }: { device?: Device; index?: number }) {
  return (
    <div className={form}>
      <label>
        Category
        <select
          className={field}
          name={'category' + index}
          required
          defaultValue={device?.category ?? ''}
        >
          <option value="">Choose category</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Size tier
        <select
          className={field}
          name={'size' + index}
          required
          defaultValue={device?.sizeTier ?? ''}
        >
          <option value="">Choose size</option>
          {SIZE_TIER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Model
        <input required className={field} name={'model' + index} defaultValue={device?.model} />
      </label>
    </div>
  )
}
export function readDevice(f: FormData, index = 0): Device {
  return {
    category: str(f, 'category' + index) as Category,
    sizeTier: str(f, 'size' + index) as SizeTier,
    model: str(f, 'model' + index),
  }
}
