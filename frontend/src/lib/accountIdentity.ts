export function validEmail(email: string) {
  const [local, domain, ...extra] = email.trim().split('@')
  return !!domain && !extra.length && email.trim().length <= 254 && local.length <= 64 &&
    /^[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*$/i.test(local) &&
    domain.includes('.') && domain.split('.').every(
      part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part),
    )
}

export function campusUserLabel(email: string) {
  if (!validEmail(email)) return 'Campus User'
  const domain = email.trim().toLowerCase().split('@')[1]
  if (domain === 'mail.apu.edu.my') return 'Student'
  if (domain === 'apu.edu.my') return 'Staff'
  return 'Campus User'
}

export function campusEmail(email: string) {
  return campusUserLabel(email) !== 'Campus User'
}

export function isAccountCode(value: string) {
  return /^ACC-\d{4}-\d{6}$/i.test(value.trim())
}

/** Resolve structured audit references without changing stored records. */
export function publicReference(value: string, accounts: { id: string; accountCode: string }[]) {
  return value.split(' · ').map(part =>
    accounts.find(a => a.id === part)?.accountCode ?? part,
  ).join(' · ')
}
