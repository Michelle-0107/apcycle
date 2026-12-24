import { categories, type Device, type SizeTier, type Category } from '@/types'
import { form, field, str } from '@/shared/components/Controls'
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
          <option value="SMALL">Small · ≤ 10 × 10 cm</option>
          <option value="MEDIUM">Medium · ≤ 30 × 30 cm</option>
          <option value="LARGE">Large · over 30 × 30 cm</option>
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
