

export function itemTone(status: string) {
  return status === 'Not Accepted' ? 'danger'
    : ['In Repair', 'Under Assessment', 'Repairable', 'Handed Over', 'Registered'].includes(status) ? 'progress' : 'good'
}
