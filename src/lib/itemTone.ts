export function itemTone(status: string) {
  return status === 'Rejected' || status === 'REJECTED'
    ? 'danger'
    : [
        'RECEIVED',
        'HANDOVER_SUBMITTED',
        'INSPECTING',
        'UNDER_REPAIR',
        'AWAITING_BATCH',
        'Received',
        'Awaiting Tech',
        'Handed Over',
        'Inspecting',
        'Under Repair',
        'Awaiting Batch',
      ].includes(status)
      ? 'progress'
      : 'good'
}
