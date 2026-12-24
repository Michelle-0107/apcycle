import { categories, keys, type EnvironmentalReport, type Item, type Impact } from '@/types'
import { day, units } from './format'
export type { EnvironmentalReport } from '@/types'

export function mytWindow(firstDay: string, lastDay: string) {
  const parse = (date: string) => {
    const ms = Date.parse(date + 'T00:00:00+08:00')
    if (!Number.isFinite(ms) || new Date(ms + 8 * 3600000).toISOString().slice(0, 10) !== date)
      throw new RangeError('Expected YYYY-MM-DD')
    return ms
  }
  const start = parse(firstDay),
    endExclusive = parse(lastDay) + day
  if (start >= endExclusive) throw new RangeError('Invalid date range')
  return { start, endExclusive }
}

export function environmentalReport(
  items: readonly Item[],
  window?: ReturnType<typeof mytWindow>,
): EnvironmentalReport {
  const empty = () => ({ count: 0, kg: 0 })
  const report: EnvironmentalReport = {
    totalItems: 0,
    totalKg: 0,
    reusedKgPercent: 0,
    recycledKgPercent: 0,
    REUSED: { ...empty(), directReuse: empty(), repaired: empty() },
    RECYCLED: empty(),
    categories: Object.fromEntries(
      categories.map((c) => [c, empty()]),
    ) as EnvironmentalReport['categories'],
    sizes: { SMALL: empty(), MEDIUM: empty(), LARGE: empty() },
    hazardousCount: 0,
    materials: { metalsKg: 0, plasticsKg: 0, pcbKg: 0, batteriesKg: 0, otherKg: 0 },
    co2Kg: 0,
  }
  for (const i of items) {
    if (i.status !== 'REUSED' && i.status !== 'RECYCLED') continue
    const ms = Date.parse(i.disposedAt ?? '')
    if (
      !Number.isFinite(ms) ||
      !i.actualWeightKg ||
      !Number.isFinite(i.actualWeightKg) ||
      (window && (ms < window.start || ms >= window.endExclusive))
    )
      continue
    const add = (v: Impact) => {
      v.count++
      v.kg = (units(v.kg) + units(i.actualWeightKg!)) / 100
    }
    add(report[i.status])
    add(report.categories[i.category])
    add(report.sizes[i.sizeTier])
    if (i.isHazardous) report.hazardousCount++
    if (i.status === 'REUSED')
      add(i.outcome === 'DIRECT_REUSE' ? report.REUSED.directReuse : report.REUSED.repaired)
    else if (i.materials)
      for (const key of keys)
        report.materials[key] = (units(report.materials[key]) + units(i.materials[key])) / 100
  }
  const total = units(report.REUSED.kg) + units(report.RECYCLED.kg)
  report.totalItems = report.REUSED.count + report.RECYCLED.count
  report.totalKg = total / 100
  report.reusedKgPercent = total ? (units(report.REUSED.kg) * 100) / total : 0
  report.recycledKgPercent = total ? (units(report.RECYCLED.kg) * 100) / total : 0
  report.co2Kg = (total * 139) / 10000
  return report
}
