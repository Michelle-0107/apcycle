import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { authoritativeNow } from '@/lib/authoritativeClock'
import { useState, useEffect } from 'react'
import { Lock, KeyRound } from 'lucide-react'
import { ApiError } from '@/services/contract'
import { demoPasskeyHint, mockMode } from '@/services'
import { useWorkspace } from '@/state/AppContext'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'

const MAX_ATTEMPTS = 5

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
  summary,
  actionLabel,
  requireReason = true,
  reasonLabel = 'Mandatory Reason',
  reasonPlaceholder = 'Enter audit reason for this irreversible action...',
  onCancel,
  onSubmit,
}: {
  title: string
  subtitle: string
  summary?: React.ReactNode
  actionLabel: string
  requireReason?: boolean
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
  const now = useAuthoritativeNow()

  useEffect(() => {
    const sync = () => {
      const state = readLockState(lockoutKey)
      setLockState(state.lockedUntil && state.lockedUntil <= authoritativeNow() ? {failures: 0, lockedUntil: 0} : state)
    }
    sync()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [lockoutKey])

  const isLocked = now < lockState.lockedUntil
  const remainSec = Math.max(0, Math.ceil((lockState.lockedUntil - now) / 1000))
  const remainMin = Math.floor(remainSec / 60)
  const remainRemSec = remainSec % 60

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isLocked) return
    if (requireReason && !reason.trim()) {
      setError('Enter a reason.')
      return
    }
    if (!passkey.trim()) {
      setError('Enter your Admin passkey.')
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
      setError(typeof res === 'string' ? res : 'A change is already in progress.')
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'PASSKEY_INVALID' || err.code === 'PASSKEY_LOCKED')) {
        const next = {
          failures: MAX_ATTEMPTS - (err.remainingAttempts ?? 0),
          lockedUntil: err.lockedUntil ? Date.parse(err.lockedUntil) : 0,
        }
        writeLockState(lockoutKey, next)
        setLockState(next)
        if (next.lockedUntil > authoritativeNow()) return
      }
      setError((err as Error).message || 'Verification failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <CenteredModal
      dismissOnBackdrop={false}
      title={title}
      subtitle={subtitle}
      onRequestClose={onCancel}
    >
      {summary}
      <form className="space-y-4" onSubmit={handleSubmit}>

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

        {requireReason && (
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
        )}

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
          hint={demoPasskeyHint}
        />

        {error && !isLocked && (
          <p role="alert" className="m-0 text-[12.5px] font-medium text-[#B91C1C]">
            {error}
          </p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-1 text-[11.5px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <KeyRound className="h-3.5 w-3.5" />
            Attempts used: {!isLocked && lockState.lockedUntil ? 0 : lockState.failures}/{MAX_ATTEMPTS}
          </span>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={busy}
              disabled={isLocked || (requireReason && !reason.trim()) || !passkey.trim()}
            >
              {actionLabel}
            </Button>
          </div>
        </div>
      </form>
    </CenteredModal>
  )
}
