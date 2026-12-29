import { updateUrlParams } from '@/lib/urlState'
import { useState, useEffect } from 'react'
import { CheckCircle2, Clock, Mail, RefreshCw, AlertCircle, ChevronLeft } from 'lucide-react'
import { api, mockMode } from '@/services'
import type { Challenge } from '@/services/contract'
import type { Account } from '@/types'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'

type VerifyState = 'form' | 'success' | 'expired'

export function VerifyEmail({
  challenge: initialChallenge,
  initialEmail,
  initialToken,
  onLogin,
  back,
}: {
  challenge?: Challenge
  initialEmail?: string
  initialToken?: string
  onLogin: (a: Account) => void
  back: () => void
}) {
  const [challenge, setChallenge] = useState<Challenge | undefined>(initialChallenge)
  const [email, setEmail] = useState(initialChallenge?.email ?? initialEmail ?? '')
  const [token, setToken] = useState(initialToken ?? '')
  const [state, setState] = useState<VerifyState>('form')
  const [verifiedAccount, setVerifiedAccount] = useState<Account | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const previewSkeleton = useSkeletonPreview()

  useEffect(() => {
    if (initialChallenge) {
      setChallenge(initialChallenge)
      setEmail(initialChallenge.email)
    } else if (initialEmail) {
      setEmail(initialEmail)
    }
    if (initialToken) {
      setToken(initialToken)
    }
  }, [initialChallenge, initialEmail, initialToken])

  if (previewSkeleton) return <AuthFormSkeleton variant="verify-email" />

  async function handleVerify(e?: React.FormEvent) {
    e?.preventDefault()
    if (!email.trim() || !token.trim()) {
      setError('Enter your APU email and 24-hour verification code.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const account = await api.auth.verifyEmail({
        email: email.trim(),
        token: token.trim(),
      })
      updateUrlParams({view: 'login', action: null, token: null, code: null, email: null}, 'replace')
      setVerifiedAccount(account)
      setState('success')
    } catch (err) {
      const msg = (err as Error).message || 'Verification failed.'
      if (/expired/i.test(msg)) {
        setState('expired')
        setError('This verification link or code has expired (valid for 24 hours). Request a new email below.')
      } else {
        setError(msg)
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleResend() {
    if (!email.trim()) {
      setError('Enter the APU email address used during sign-up.')
      return
    }
    setResending(true)
    setError('')
    setNotice('')
    try {
      const next = await api.auth.resendVerification({ email: email.trim() })
      updateUrlParams({view: 'verify-email', action: null, token: null, code: null, email: null}, 'replace')
      setChallenge(next)
      setToken('')
      setState('form')
      setNotice('A new 24-hour verification email has been sent.')
    } catch (err) {
      setError((err as Error).message || 'Could not resend verification email.')
    } finally {
      setResending(false)
    }
  }

  if (state === 'success' && verifiedAccount) {
    return (
      <div className="simple-state space-y-4">
        <span className="state-icon bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={30} />
        </span>
        <h2>Email verified</h2>
        <p>
          Your APU campus account <strong>{verifiedAccount.accountCode}</strong> is now active. You
          can book priority drop-off slots, track items, and redeem Eco-Points vouchers.
        </p>
        <Button full size="lg" onClick={() => onLogin(verifiedAccount)}>
          Continue to APCycle
        </Button>
      </div>
    )
  }

  if (state === 'expired') {
    return (
      <div className="space-y-4">
        <button type="button" className="back-link" onClick={back}>
          <ChevronLeft size={17} /> Back to sign in
        </button>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center space-y-3">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Clock size={24} />
          </span>
          <h2 className="m-0 text-xl font-bold text-[#0F172A]">Verification link expired</h2>
          <p className="m-0 text-sm text-amber-900">
            Verification codes expire after <strong>24 hours</strong>. Resend a fresh verification
            email to <strong>{email || 'your APU inbox'}</strong> to activate your account.
          </p>
        </div>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-[#B91C1C]"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <Field
          label="APU email"
          type="email"
          name="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your registered APU email"
          required
        />
        <Button full size="lg" loading={resending} onClick={handleResend}>
          <RefreshCw size={16} /> Resend Verification Email
        </Button>
        <button type="button" className="link-button mx-auto block" onClick={() => setState('form')}>
          Enter a new verification code
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <button type="button" className="back-link" onClick={back}>
        <ChevronLeft size={17} /> Back to sign in
      </button>
      <div className="auth-heading auth-heading--left">
        <h2>Verify your APU email</h2>
        <p>
          Enter the verification code sent to your APU inbox. Codes stay valid for{' '}
          <strong>24 hours</strong>.
        </p>
      </div>

      {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && challenge?.demoToken && (
        <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-900">
          <Mail size={16} className="mt-0.5 shrink-0 text-[#1D4ED8]" />
          <div>
            <strong className="block text-xs uppercase tracking-wider text-[#1D4ED8]">
              Mock Verification Email
            </strong>
            <span className="font-mono text-sm font-bold">{challenge.demoToken}</span>
            <button
              type="button"
              onClick={() => setToken(challenge.demoToken ?? '')}
              className="ml-2 text-xs font-semibold text-[#1D4ED8] underline"
            >
              Use code
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
        >
          {notice}
        </div>
      )}

      <form className="auth-form" onSubmit={handleVerify}>
        <Field
          label="APU email"
          type="email"
          name="email"
          value={email}
          readOnly={Boolean(challenge?.email)}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your registered APU email"
          required
        />
        <Field
          label="Verification code"
          name="token"
          value={token}
          onChange={(e) => {
            setToken(e.target.value)
            setError('')
          }}
          placeholder="Enter 8-character code"
          required
          error={error}
        />
        <Button full size="lg" loading={busy}>
          Verify Email
        </Button>
      </form>

      <div className="flex flex-col items-center gap-2 pt-2 text-center text-sm text-[var(--muted)]">
        <span>Didn’t receive it or link expired after 24 hours?</span>
        <button
          type="button"
          disabled={resending}
          onClick={handleResend}
          className="link-button inline-flex items-center gap-1.5 font-semibold disabled:opacity-50"
        >
          <RefreshCw size={14} className={resending ? 'animate-spin' : ''} />
          Resend Verification Email
        </button>
      </div>
    </div>
  )
}
