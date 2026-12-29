import assert from 'node:assert/strict'

export function checkAwards(db, i) {
  const awards = db.auditLogs.filter((l) => l.ref === i.id && l.action === 'ECO_POINTS_AWARDED')
  assert.equal(awards.length, i.donorUserId === null ? 0 : 1, i.id)
  if (i.donorUserId === null) {
    assert.equal(i.settledEcoPoints, 0)
    assert.equal(i.settledRewardPoints, 0)
  } else {
    assert.equal(awards[0].beneficiary, i.donorUserId)
    assert.equal(awards[0].delta, i.settledEcoPoints)
  }
}

export function checkSeedChronology(db, now) {
  const hour = 3600000
  for (const slot of db.slots) {
    if (slot.status === 'COMPLETED') assert.ok(Date.parse(slot.start) + 2 * hour <= now, slot.id)
    if (Date.parse(slot.week) - 24 * hour <= now) {
      assert.ok(!['UNCLAIMED', 'PENDING_DROP'].includes(slot.status), slot.id)
      assert.ok(Number.isInteger(slot.emptySlotsAtLock), slot.id)
    } else if (!slot.collectorId) {
      assert.equal(slot.status, 'UNCLAIMED', slot.id)
    }
  }
  for (const table of ['auditLogs', 'opsLedger', 'notifications', 'attendance', 'weeklyEvaluations',
    'payouts', 'emails', 'items', 'rejections', 'vouchers', 'handovers', 'batches', 'accounts']) {
    for (const row of db[table]) {
      for (const field of ['at', 'createdAt', 'submittedAt', 'confirmedAt', 'disposedAt', 'redeemedAt']) {
        if (row[field] != null) assert.ok(Date.parse(row[field]) <= now, table + ' ' + row.id + ' ' + field)
      }
    }
  }
  for (const event of db.auditLogs.filter((l) => l.action === 'DROP_REQUESTED')) {
    const week = Date.parse(db.slots.find((s) => s.id === event.ref).week)
    const at = Date.parse(event.at)
    assert.ok(at >= week - 7 * 24 * hour && at < week - 24 * hour, event.ref)
    if (db.notifications.length) assert.ok(db.notifications.some((n) =>
      n.kind === 'DROP_REQUESTED' && n.refId === event.ref && n.at === event.at))
  }
}

export function checkSeed(db, { hour, units, settlement, batchChecksum }) {
  for (const r of db.rewards)
    assert.equal(r.version, 1 + db.vouchers.filter((v) => v.rewardId === r.id).length, r.id)
  const refs = new Set(db.settled)
  for (const rows of [
    db.accounts,
    db.slots,
    db.tickets,
    db.bookings,
    db.items,
    db.handovers,
    db.batches,
    db.vouchers,
    db.rejections,
    db.payouts,
    db.opsLedger,
    db.auditLogs,
    db.notifications,
  ]) {
    assert.equal(new Set(rows.map((r) => r.id)).size, rows.length, 'Duplicate record ID')
    for (const row of rows) refs.add(row.id)
  }
  for (const l of [...db.opsLedger, ...db.auditLogs])
    assert.ok(refs.has(l.ref), l.id + ' → ' + l.ref)
  for (const n of db.notifications) assert.ok(refs.has(n.refId), n.id)
  for (const a of db.accounts) {
    const ledger = db.opsLedger.filter((l) => l.userId === a.id).reverse()
    let ops = 0,
      stake = 0
    assert.equal(ledger.filter(l => l.type === 'INITIAL_STAKE').length, a.role === 'COLLECTOR' ? 1 : 0)
    for (const l of ledger) {
      assert.ok(l.amount > 0 && l.debitAccount !== l.creditAccount)
      const sign = l.debitAccount === l.dimension ? -1 : 1
      assert.equal(sign > 0 ? l.creditAccount : l.debitAccount, l.dimension)
      assert.equal(
        sign > 0 ? l.debitAccount : l.creditAccount,
        l.type === 'CASH_PAYOUT' ? 'PAYOUT_DISBURSED' : 'SYSTEM_OPS_POOL',
      )
      if (l.dimension === 'STAFF_OPS_POINTS') ops += sign * units(l.amount)
      else stake += sign * l.amount
      assert.ok(ops >= 0 && stake >= 0 && stake <= 75, l.id)
      assert.ok(
        db.auditLogs.some(
          (r) =>
            r.ref === l.ref &&
            r.at === l.at &&
            r.beneficiary === a.id &&
            r.delta === sign * l.amount,
        ),
        l.id,
      )
    }
    assert.equal(units(a.opsPointsBalance ?? 0), ops, a.id)
    assert.equal(a.depositStakePts, a.role === 'COLLECTOR' ? stake : null, a.id)
    const earned = db.items
      .filter((i) => i.donorUserId === a.id)
      .reduce((n, i) => n + i.settledEcoPoints, 0)
    const spent = db.vouchers.filter((v) => v.userId === a.id).reduce((n, v) => n + v.cost, 0)
    assert.equal(a.ecoPoints, earned)
    assert.equal(a.rewardPoints, earned - spent)
    assert.ok(a.rewardPoints >= 0)
    if (a.role === 'CAMPUS_USER') assert.equal(a.strikes.length, a.strikeCount)
    for (const strike of a.strikes) {
      assert.ok(
        db.auditLogs.some(
          (l) =>
            l.ref === strike.ref &&
            l.at === strike.at &&
            l.action === strike.reason &&
            l.beneficiary === a.id,
        ),
      )
      assert.ok(
        db.notifications.some(
          (n) => n.kind === 'STRIKE_ISSUED' && n.refId === strike.ref && n.at === strike.at,
        ) || !db.notifications.length,
      )
    }
  }
  for (const p of db.payouts)
    assert.deepEqual(
      db.opsLedger
        .filter((l) => l.type === 'CASH_PAYOUT' && l.ref === p.id)
        .map((l) => [l.userId, l.amount, l.at]),
      [[p.userId, p.amount, p.at]],
    )
  for (const s of db.slots.filter((s) => s.missed || s.status === 'COMPLETED')) {
    const events = db.attendance.filter((r) => r.slotId === s.id && r.collectorId === s.collectorId)
    assert.equal(events.length, 1, s.id)
    const [r] = events
    const entries = db.opsLedger.filter((l) => l.ref === s.id && l.userId === s.collectorId)
    assert.equal(r.outcome, s.missed ? 'NO_SHOW' : 'COMPLETED')
    assert.equal(
      entries.reduce((n, l) => n + l.amount, 0),
      s.missed ? r.policy.stakeLoss : r.awarded,
    )
  }
  for (const i of db.items) {
    const h = db.handovers.find((h) => h.id === i.handoverId)
    const due = h?.confirmedAt
      ? Date.parse(h.confirmedAt) +
        hour * (i.isHazardous ? db.settings.hazardHours : db.settings.normalHours)
      : null
    assert.equal(i.slaDueAt, due === null ? null : new Date(due).toISOString(), i.id)
    assert.equal(i.initialWeightKg === null, i.actualWeightKg === null, i.id)
    const events = db.auditLogs.filter((l) => l.ref === i.id).reverse()
    const edits = events.filter((l) => l.action === 'WEIGHT_EDITED')
    assert.equal(edits.length, Number(i.initialWeightKg !== i.actualWeightKg), i.id)
    for (const e of edits) {
      assert.ok(e.at > h.confirmedAt && e.at < i.disposedAt)
      assert.equal(e.detail, i.initialWeightKg + ' → ' + i.actualWeightKg)
    }
    const repairs = events.filter((l) => l.action === 'REPAIR_STARTED')
    assert.deepEqual(
      repairs.map((l) => l.detail),
      i.tracks.concat(i.activeRepairTrack ?? []),
    )
    if (i.outcome === 'BER_RECYCLE') assert.ok(repairs.length && repairs.at(-1).at < i.disposedAt)
    if (i.disposedAt) {
      checkAwards(db, i)
      for (const [field, value] of Object.entries(settlement(i, db.settings, i.disposedAt)))
        assert.equal(i[field], value, i.id + ' ' + field)
      const credit = db.opsLedger.filter((l) => l.ref === i.id)
      assert.deepEqual(
        credit.map((l) => [l.userId, l.amount]),
        i.settledOpsPoints ? [[i.ownerTechId, i.settledOpsPoints]] : [],
      )
    }
  }
  for (const h of db.handovers) {
    const slot = db.slots.find((s) => s.id === h.slotId)
    assert.equal(slot.collectorId, h.collectorId)
    assert.equal(slot.status, 'COMPLETED')
    if (h.confirmedAt) assert.ok(Date.parse(h.confirmedAt) >= Date.parse(h.submittedAt), h.id)
    const visits = new Set(db.tickets.filter((t) => t.slotId === h.slotId).map((t) => t.id))
    const ready = db.items.filter((i) => visits.has(i.ticketId) && i.collectorId === h.collectorId &&
      Date.parse(i.createdAt) <= Date.parse(h.submittedAt))
    assert.deepEqual([...h.items].sort(), ready.map((i) => i.id).sort(), h.id)
    for (const i of ready) assert.equal(i.handoverId, h.id)
    const submitted = db.auditLogs.find((l) => l.ref === h.id && l.action === 'HANDOVER_SUBMITTED')
    assert.equal(submitted.at, h.submittedAt)
    assert.ok(submitted.detail.startsWith(h.items.length + ' item'))
    for (const id of h.items) assert.ok(submitted.detail.includes(id))
    if (h.confirmedAt)
      assert.ok(
        db.auditLogs.some(
          (l) => l.ref === h.id && l.action === 'HANDOVER_CONFIRMED' && l.at === h.confirmedAt,
        ),
      )
    else
      assert.ok(
        db.notifications.some(
          (n) => n.refId === h.id && n.message.includes(h.items.length + ' item'),
        ),
      )
  }
  for (const b of db.batches) {
    assert.equal(b.version, b.status === 'CONFIRMED' ? 2 : 1)
    assert.equal(batchChecksum(b), db.batchChecks[b.id])
    assert.equal(b.status, b.receipt.stamp)
    assert.equal(
      b.status === 'CONFIRMED',
      db.auditLogs.some((l) => l.action === 'BATCH_CONFIRMED' && l.ref === b.id),
    )
  }
}

export function checkOracle(db, { environmentalReport, mytWindow, resolveVerifiedReportItems }) {
  const report = environmentalReport(db.items, mytWindow('2026-01-01', '2026-12-31'), db.batches)
  assert.deepEqual(
    [report.totalItems, report.totalKg, report.co2Kg.toFixed(2), report.hazardousCount],
    [9, 30.66, '42.62', 1],
  )
  assert.deepEqual(report.REUSED, {
    count: 5,
    kg: 5.66,
    directReuse: { count: 2, kg: 1.31 },
    repaired: { count: 3, kg: 4.35 },
  })
  assert.deepEqual(report.RECYCLED, { count: 4, kg: 25 })
  assert.deepEqual(report.materials, {
    metalsKg: 13.1,
    plasticsKg: 4.1,
    pcbKg: 3,
    batteriesKg: 3.1,
    otherKg: 1.7,
  })
  const pending = db.batches.find((b) => b.id === 'RB-005')
  assert.equal(pending.status, 'PENDING_ADMIN')
  assert.equal(pending.totalWeightKg, 5.4)
  assert.ok(
    resolveVerifiedReportItems(db.items, db.batches).every((i) => !pending.items.includes(i.id)),
  )
}
