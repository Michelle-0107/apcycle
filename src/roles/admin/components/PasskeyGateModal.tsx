import { useState, useEffect } from 'react'
import { ShieldAlert, Lock, KeyRound } from 'lucide-react'
import { mockMode } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'

const MAX_ATTEMPTS = 5
const LOCKOUT_MS = 30 * 60 * 1000

interface LockState {
  failures: number
  lockedUntil: number
}

function getLockoutKey(userId: string) {
  return `apcycle_admin_passkey_state_${mockMode ? 'mock' : 'api'}_${userId}`
}

function readLockState(storageKey: string): LockState {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return { failures: 0, lockedUntil: 0 }
    return JSON.parse(raw) as LockState
  } catch {
    return { failures: 0, lockedUntil: 0 }
  }
}

function writeLockState(storageKey: string, state: LockState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    // ignore storage quota errors
  }
}

export function PasskeyGateModal({
  title,
  subtitle,
  actionLabel,
  reasonLabel = 'Mandatory Reason',
  reasonPlaceholder = 'Enter audit reason for this irreversible action...',
  onCancel,
  onSubmit,
}: {
  title: string
  subtitle: string
  actionLabel: string
  reasonLabel?: string
  reasonPlaceholder?: string
  onCancel: () => void
  onSubmit: (payload: { reason: string; passkey: string }) => Promise<boolean | string | void>
}) {
  const workspace = useWorkspace()
  const lockoutKey = getLockoutKey(workspace?.data.me.id ?? 'anonymous')
  const [reason, setReason] = useState('')
  const [passkey, setPasskey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [lockState, setLockState] = useState<LockState>(() => readLockState(lockoutKey))
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    setLockState(readLockState(lockoutKey))
  }, [lockoutKey])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const isLocked = now < lockState.lockedUntil
  const remainSec = Math.max(0, Math.ceil((lockState.lockedUntil - now) / 1000))
  const remainMin = Math.floor(remainSec / 60)
  const remainRemSec = remainSec % 60

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isLocked) return
    if (!reason.trim()) {
      setError('A mandatory reason is required.')
      return
    }
    if (!passkey.trim()) {
      setError('Enter your Admin passkey to continue.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await onSubmit({ reason: reason.trim(), passkey })
      if (res === true || res === undefined) {
        writeLockState(lockoutKey, { failures: 0, lockedUntil: 0 })
        return
      }
      const msg = typeof res === 'string' ? res : 'Invalid passkey.'
      if (/locked/i.test(msg)) {
        const next = { failures: MAX_ATTEMPTS, lockedUntil: Date.now() + LOCKOUT_MS }
        writeLockState(lockoutKey, next)
        setLockState(next)
        setError('Passkey locked for 30 minutes due to 5 failed attempts.')
      } else if (/passkey/i.test(msg)) {
        const nextFailures = lockState.failures + 1
        const next =
          nextFailures >= MAX_ATTEMPTS
            ? { failures: 0, lockedUntil: Date.now() + LOCKOUT_MS }
            : { failures: nextFailures, lockedUntil: 0 }
        writeLockState(lockoutKey, next)
        setLockState(next)
        setError(
          next.lockedUntil > Date.now()
            ? '5 failed attempts reached. Passkey gate locked for 30 minutes.'
            : `${msg} (${MAX_ATTEMPTS - next.failures} attempt${
                MAX_ATTEMPTS - next.failures === 1 ? '' : 's'
              } remaining before 30-min lockout.)`,
        )
      } else {
        setError(msg)
      }
    } catch (err) {
      const msg = (err as Error).message || 'Verification failed.'
      if (/locked/i.test(msg)) {
        const next = { failures: 0, lockedUntil: Date.now() + LOCKOUT_MS }
        writeLockState(lockoutKey, next)
        setLockState(next)
      } else if (/passkey/i.test(msg)) {
        const nextFailures = lockState.failures + 1
        const next =
          nextFailures >= MAX_ATTEMPTS
            ? { failures: 0, lockedUntil: Date.now() + LOCKOUT_MS }
            : { failures: nextFailures, lockedUntil: 0 }
        writeLockState(lockoutKey, next)
        setLockState(next)
      }
      setError(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <CenteredModal
      title={title}
      subtitle={subtitle}
      onRequestClose={onCancel}
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <p className="m-0 leading-snug">
            <strong>Security Check Required.</strong> This action is logged in the immutable audit
            trail. 5 consecutive failed passkey attempts trigger a <strong>30-minute lockout</strong>.
          </p>
        </div>

        {isLocked && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 text-[13px] font-semibold text-amber-950"
          >
            <Lock className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              Passkey locked — try again in{' '}
              <span className="font-mono tabular-nums">
                {String(remainMin).padStart(2, '0')}:{String(remainRemSec).padStart(2, '0')}
              </span>
            </span>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-[12.5px] font-semibold text-[#0F172A]">
            {reasonLabel} <span className="text-red-600">*</span>
          </label>
          <textarea
            required
            rows={3}
            disabled={isLocked || busy}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value)
              setError('')
            }}
            placeholder={reasonPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-blue-700/20 disabled:bg-slate-100"
          />
        </div>

        <Field
          label="Admin Passkey"
          name="passkey"
          type="password"
          required
          disabled={isLocked || busy}
          value={passkey}
          onChange={(e) => {
            setPasskey(e.target.value)
            setError('')
          }}
          placeholder="Enter admin passkey"
          hint={mockMode ? 'Demo passkey: APCycle-Demo-2026' : undefined}
        />

        {error && !isLocked && (
          <p role="alert" className="m-0 text-[12.5px] font-medium text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between pt-1 text-[11.5px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <KeyRound className="h-3.5 w-3.5" />
            Attempts used: {lockState.failures}/{MAX_ATTEMPTS}
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={busy}
              disabled={isLocked || !reason.trim() || !passkey.trim()}
            >
              {actionLabel}
            </Button>
          </div>
        </div>
      </form>
    </CenteredModal>
  )
}
