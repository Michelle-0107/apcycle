import { ProgressBar } from '@/shared/components/ProgressBar'

const textColors = {
  red: 'text-red-700',
  amber: 'text-amber-800',
  emerald: 'text-emerald-700',
}

type Feedback = { tone: keyof typeof textColors; value: number; message: string }

// Numbers and symbols improve the strength suggestion, not submission eligibility.
function strength(password: string): Feedback {
  const remaining = 8 - password.length
  const hasNumber = /\d/.test(password)
  const hasSymbol = /[^A-Za-z0-9]/.test(password)
  const missing: string[] = []
  if (remaining > 0) missing.push(`${remaining} more character${remaining === 1 ? '' : 's'}`)
  if (!hasNumber) missing.push('a number')
  if (!hasSymbol) missing.push('a symbol')
  if (!missing.length) return { tone: 'emerald', value: 100, message: 'Strong password' }

  const list = new Intl.ListFormat('en', { type: 'conjunction' }).format(missing)
  return {
    tone: missing.length === 3 ? 'red' : 'amber',
    value: Math.min(password.length, 8) * 5 + (hasNumber ? 30 : 0) + (hasSymbol ? 30 : 0),
    message: `Add ${list}`,
  }
}

function match(password: string, confirm: string): Feedback {
  if (!password) return { tone: 'amber', value: 25, message: 'Enter a password above first' }
  if (password === confirm) return { tone: 'emerald', value: 100, message: 'Passwords match' }
  if (password.startsWith(confirm)) {
    return { tone: 'amber', value: Math.max(5, Math.round(90 * confirm.length / password.length)), message: 'Passwords do not match' }
  }
  return { tone: 'red', value: 50, message: 'Passwords do not match' }
}

export function PasswordFeedback({ password, confirm, fieldError }: {
  password: string
  confirm?: string
  fieldError?: string
}) {
  if (!(confirm ?? password).length) return null
  const { tone, value, message } = confirm === undefined ? strength(password) : match(password, confirm)
  return (
    <div className="mt-2 grid gap-1.5">
      <div aria-hidden="true">
        <ProgressBar tone={tone} value={value} />
      </div>
      {!fieldError && (
        <span role="status" className={`text-[13px] leading-5 ${textColors[tone]}`}>{message}</span>
      )}
    </div>
  )
}
