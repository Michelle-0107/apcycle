import {
  categories,
  keys,
  type EnvironmentalReport,
  type Item,
  type Impact,
  type RecyclingBatch,
} from '@/types'
import { day, precise, units } from './format'
export type { EnvironmentalReport } from '@/types'

export class BatchSnapshotError extends Error {
  constructor(
    public batchId: string,
    detail: string,
  ) {
    super(`Invalid confirmed batch snapshot (${batchId}): ${detail}`)
    this.name = 'BatchSnapshotError'
  }
}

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

export function validateConfirmedBatchSnapshot(batch: RecyclingBatch): Item[] {
  const batchId = typeof batch?.id === 'string' && batch.id.trim() ? batch.id : 'UNKNOWN_BATCH'
  if (!batch || batch.status !== 'CONFIRMED') {
    throw new BatchSnapshotError(batchId, 'Expected CONFIRMED batch status.')
  }
  if (!/^RB-\d{3,}$/.test(batchId)) {
    throw new BatchSnapshotError(batchId, 'Malformed batch identifier.')
  }
  if (
    typeof batch.recyclerId !== 'string' ||
    !/^REC-\d{3,}$/.test(batch.recyclerId) ||
    !batch.recyclerSnapshot ||
    batch.recyclerSnapshot.id !== batch.recyclerId ||
    typeof batch.recyclerSnapshot.name !== 'string' ||
    !batch.recyclerSnapshot.name.trim()
  ) {
    throw new BatchSnapshotError(batchId, 'Missing or mismatched frozen recycler snapshot.')
  }
  if (
    !batch.receipt ||
    batch.receipt.id !== 'RCP-' + batchId ||
    batch.receipt.stamp !== 'CONFIRMED' ||
    !Number.isFinite(Date.parse(batch.receipt.createdAt))
  ) {
    throw new BatchSnapshotError(batchId, 'Missing or unconfirmed electronic recycle receipt.')
  }
  if (!Array.isArray(batch.items) || batch.items.length === 0) {
    throw new BatchSnapshotError(batchId, 'Batch member ID list is empty.')
  }
  const memberSet = new Set(batch.items)
  if (memberSet.size !== batch.items.length || batch.items.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new BatchSnapshotError(batchId, 'Duplicate or invalid member item IDs.')
  }
  if (!Array.isArray(batch.itemSnapshots) || batch.itemSnapshots.length !== batch.items.length) {
    throw new BatchSnapshotError(batchId, 'Snapshot count does not match confirmed batch membership.')
  }
  if (!precise(batch.totalWeightKg) || batch.totalWeightKg <= 0) {
    throw new BatchSnapshotError(batchId, 'Invalid frozen batch totalWeightKg.')
  }
  if (!batch.materialsTotal || typeof batch.materialsTotal !== 'object') {
    throw new BatchSnapshotError(batchId, 'Missing frozen batch materialsTotal.')
  }
  for (const k of keys) {
    if (!Object.prototype.hasOwnProperty.call(batch.materialsTotal, k) || !precise(batch.materialsTotal[k])) {
      throw new BatchSnapshotError(batchId, `Invalid frozen batch material total for ${k}.`)
    }
  }

  const seenSnapIds = new Set<string>()
  let totalWeightUnits = 0
  const materialSumUnits: Record<(typeof keys)[number], number> = {
    metalsKg: 0,
    plasticsKg: 0,
    pcbKg: 0,
    batteriesKg: 0,
    otherKg: 0,
  }
  const validated: Item[] = []

  for (const snap of batch.itemSnapshots) {
    if (!snap || typeof snap.id !== 'string' || !memberSet.has(snap.id)) {
      throw new BatchSnapshotError(batchId, `Unexpected or missing item snapshot ${String(snap?.id ?? '')}.`)
    }
    if (seenSnapIds.has(snap.id)) {
      throw new BatchSnapshotError(batchId, `Duplicate item snapshot ${snap.id}.`)
    }
    seenSnapIds.add(snap.id)

    if (
      snap.batchId !== batchId ||
      !categories.includes(snap.category) ||
      !['SMALL', 'MEDIUM', 'LARGE'].includes(snap.sizeTier) ||
      typeof snap.isHazardous !== 'boolean'
    ) {
      throw new BatchSnapshotError(batchId, `Invalid category, size tier, or hazard metadata on ${snap.id}.`)
    }
    if (snap.outcome !== 'DIRECT_RECYCLE' && snap.outcome !== 'BER_RECYCLE') {
      throw new BatchSnapshotError(batchId, `Invalid recycling outcome on ${snap.id}.`)
    }
    if (!snap.disposedAt || !Number.isFinite(Date.parse(snap.disposedAt))) {
      throw new BatchSnapshotError(batchId, `Missing disposedAt timestamp on ${snap.id}.`)
    }
    if (
      snap.initialWeightKg === null ||
      !precise(snap.initialWeightKg) ||
      snap.initialWeightKg <= 0 ||
      snap.actualWeightKg === null ||
      !precise(snap.actualWeightKg) ||
      snap.actualWeightKg <= 0
    ) {
      throw new BatchSnapshotError(batchId, `Invalid frozen weights on ${snap.id}.`)
    }
    const mat = snap.materials
    if (!mat || typeof mat !== 'object') {
      throw new BatchSnapshotError(batchId, `Missing 5-material breakdown on ${snap.id}.`)
    }
    let itemMatUnits = 0
    for (const k of keys) {
      if (!Object.prototype.hasOwnProperty.call(mat, k) || !precise(mat[k])) {
        throw new BatchSnapshotError(batchId, `Invalid material weight ${k} on ${snap.id}.`)
      }
      const u = units(mat[k])
      itemMatUnits += u
      materialSumUnits[k] += u
    }
    const weightUnits = units(snap.actualWeightKg)
    if (itemMatUnits !== weightUnits) {
      throw new BatchSnapshotError(
        batchId,
        `5-material sum (${(itemMatUnits / 100).toFixed(2)} kg) does not equal actualWeightKg (${snap.actualWeightKg.toFixed(2)} kg) on ${snap.id}.`,
      )
    }
    if (mat.otherNote !== null && (typeof mat.otherNote !== 'string' || mat.otherNote.trim().length > 120))
      throw new BatchSnapshotError(batchId, 'Invalid material note on ' + snap.id)
    if (units(mat.otherKg) > 0) {
      const note = typeof mat.otherNote === 'string' ? mat.otherNote.trim() : ''
      if (!note || note.length > 120) {
        throw new BatchSnapshotError(batchId, `Missing or invalid otherNote on ${snap.id}.`)
      }
    }

    totalWeightUnits += weightUnits
    validated.push({
      ...snap,
      batchId,
      status: 'RECYCLED',
      materials: { ...mat },
      tracks: Array.isArray(snap.tracks) ? [...snap.tracks] : [],
    })
  }

  if (totalWeightUnits !== units(batch.totalWeightKg)) {
    throw new BatchSnapshotError(
      batchId,
      `Snapshot weight sum (${(totalWeightUnits / 100).toFixed(2)} kg) does not equal batch totalWeightKg (${batch.totalWeightKg.toFixed(2)} kg).`,
    )
  }
  for (const k of keys) {
    if (materialSumUnits[k] !== units(batch.materialsTotal[k])) {
      throw new BatchSnapshotError(
        batchId,
        `Snapshot ${k} sum (${(materialSumUnits[k] / 100).toFixed(2)} kg) does not equal batch materialsTotal.${k} (${batch.materialsTotal[k].toFixed(2)} kg).`,
      )
    }
  }

  return validated
}

export function resolveVerifiedReportItems(
  items: readonly Item[],
  batches?: readonly RecyclingBatch[],
): Item[] {
  batches ??= []

  const resolved: Item[] = []
  const confirmedItemIds = new Set<string>()
  const pendingItemIds = new Set<string>()
  const seenBatchIds = new Set<string>()

  for (const b of batches) {
    const batchId = typeof b?.id === 'string' && b.id.trim() ? b.id : 'UNKNOWN_BATCH'
    if (!b || seenBatchIds.has(batchId)) {
      throw new BatchSnapshotError(batchId, 'Duplicate batch ID in history.')
    }
    seenBatchIds.add(batchId)

    if (b.status === 'PENDING_ADMIN') {
      for (const id of b.items ?? []) {
        if (confirmedItemIds.has(id) || pendingItemIds.has(id)) {
          throw new BatchSnapshotError(batchId, `Item ${id} belongs to multiple batches.`)
        }
        pendingItemIds.add(id)
      }
      continue
    }

    if (b.status !== 'CONFIRMED') {
      throw new BatchSnapshotError(batchId, `Unsupported batch status ${String(b.status)}.`)
    }

    const snapshots = validateConfirmedBatchSnapshot(b)
    for (const snap of snapshots) {
      if (confirmedItemIds.has(snap.id) || pendingItemIds.has(snap.id)) {
        throw new BatchSnapshotError(batchId, `Item ${snap.id} appears in multiple batches.`)
      }
      confirmedItemIds.add(snap.id)
      resolved.push(snap)
    }
  }

  const seenReusedIds = new Set<string>()
  for (const i of items) {
    if (i.status === 'RECYCLED' && !confirmedItemIds.has(i.id)) {
      throw new BatchSnapshotError(
        i.batchId ?? 'MISSING_BATCH',
        `Recycled item ${i.id} has no validated confirmed batch snapshot.`,
      )
    }
    if (i.status === 'REUSED') {
      if (i.batchId || confirmedItemIds.has(i.id) || pendingItemIds.has(i.id)) {
        throw new BatchSnapshotError(
          i.batchId ?? i.id,
          `Reused item ${i.id} cannot also be linked to a recycling batch.`,
        )
      }
      if (seenReusedIds.has(i.id)) {
        throw new BatchSnapshotError(i.id, `Duplicate reused item ${i.id}.`)
      }
      seenReusedIds.add(i.id)
      resolved.push(i)
    }
  }

  return resolved
}

export function environmentalReport(
  items: readonly Item[],
  window?: ReturnType<typeof mytWindow>,
  batches?: readonly RecyclingBatch[],
): EnvironmentalReport {
  return aggregateReport(resolveVerifiedReportItems(items, batches), window)
}

// Internal aggregation for previously verified rows, including filtered time buckets.
export function aggregateReport(
  sourceItems: readonly Item[],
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
  for (const i of sourceItems) {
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
