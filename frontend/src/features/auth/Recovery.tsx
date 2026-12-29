import { useEffect, useState } from 'react'
import { api, mockMode } from '@/services'
import type { Challenge } from '@/services/contract'
import { Bell, ChevronLeft, ShieldCheck } from 'lucide-react'
import type { AuthView } from '@/types'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'
import { PasswordFeedback } from './PasswordFeedback'

function ResetPasswordFields({ mismatch }: { mismatch: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const confirmError = password && confirm && password !== confirm ? mismatch : ''
  return (
    <>
      <div>
        <Field
          name="password"
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          label="New password"
          type="password"
          placeholder="Enter new password"
        />
        <PasswordFeedback password={password} />
      </div>
      <div>
        <Field
          label="Confirm new password"
          name="confirm"
          onChange={(e) => setConfirm(e.target.value)}
          required
          type="password"
          placeholder="Enter password again"
        />
        <PasswordFeedback password={password} confirm={confirm} fieldError={confirmError} />
        {confirmError && <span role="alert">{confirmError}</span>}
      </div>
    </>
  )
}

export function Recovery({
  view,
  initialEmail,
  initialToken,
  onNavigate,
}: {
  view: AuthView
  initialEmail?: string
  initialToken?: string
  onNavigate: (v: AuthView) => void
}) {
  const [challenge, set] = useState<Challenge>(),
    [email, setEmail] = useState(initialEmail ?? ''),
    [token, setToken] = useState(initialToken ?? ''),
    [error, fail] = useState(''),
    [pending, busy] = useState(false)
  const previewSkeleton = useSkeletonPreview()

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail)
    if (initialToken) setToken(initialToken)
  }, [initialEmail, initialToken])

  useEffect(() => {
    fail('')
  }, [view])

  const resolvedEmail = (challenge?.email ?? email).trim()

  async function send(rawEmail: string) {
    const targetEmail = rawEmail.trim()
    if (!targetEmail) {
      fail('Enter your account email address first.')
      onNavigate('forgot')
      return
    }
    busy(true)
    fail('')
    try {
      const next = await api.auth.recover({ email: targetEmail })
      set(next)
      setEmail(next.email)
      onNavigate('inbox')
    } catch (e) {
      fail((e as Error).message)
    } finally {
      busy(false)
    }
  }
  const isInbox = view === 'inbox'
  const isReset = view === 'reset'
  const isSuccess = view === 'reset-success'
  const mismatch = isReset && error === 'Passwords do not match.' ? error : ''
  if (previewSkeleton) {
    return (
      <AuthFormSkeleton
        variant={isSuccess ? 'reset-success' : isInbox ? 'inbox' : isReset ? 'reset' : 'forgot'}
      />
    )
  }
  if (isInbox || isSuccess)
    return (
      <div className="simple-state">
        <span className="state-icon">
          {isSuccess ? <ShieldCheck size={30} /> : <Bell size={28} />}
        </span>
        <h2>{isSuccess ? 'Password updated' : 'Check your inbox'}</h2>
        <p>
          {isSuccess ? (
            'Your password has been reset successfully. You can now sign in with your new password.'
          ) : (
            <>
              If {resolvedEmail ? <strong>{resolvedEmail}</strong> : 'your account email'} is
              registered, a reset code will arrive shortly. It expires in 15 minutes.{' '}
              {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && challenge?.demoToken && <strong>Mock code · {challenge.demoToken}</strong>}
            </>
          )}
        </p>
        <Button full size="lg" onClick={() => onNavigate(isSuccess ? 'login' : 'reset')}>
          {isSuccess ? 'Back to sign in' : 'Enter reset code'}
        </Button>
        {!isSuccess && (
          <button
            type="button"
            className="link-button"
            disabled={pending}
            onClick={() => {
              if (!resolvedEmail) {
                onNavigate('forgot')
                return
              }
              void send(resolvedEmail)
            }}
          >
            {resolvedEmail ? 'Send again' : 'Request a new reset code'}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    )
  return (
    <>
      <button type="button" className="back-link" onClick={() => onNavigate('login')}>
        <ChevronLeft size={17} /> Back to sign in
      </button>
      <div className="auth-heading auth-heading--left">
        <h2>{isReset ? 'Create new password' : 'Forgot your password?'}</h2>
        <p>
          {isReset
            ? 'Choose a strong password you haven’t used before.'
            : 'No worries. Enter your account email and we’ll send you reset instructions.'}
        </p>
      </div>
      <form
        className="auth-form"
        onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          if (!isReset) return send(String(f.get('email') ?? email))
          const targetEmail = (challenge?.email ?? String(f.get('email') ?? email)).trim()
          const targetToken = String(f.get('token') ?? token).trim()
          const password = String(f.get('password') ?? '')
          const confirm = String(f.get('confirm') ?? '')
          if (!targetEmail) return fail('Enter your account email address.')
          if (!targetToken) return fail('Enter your reset code.')
          if (password !== confirm) return fail('Passwords do not match.')
          busy(true)
          fail('')
          try {
            await api.auth.resetPassword({
              email: targetEmail,
              token: targetToken,
              password,
            })
            onNavigate('reset-success')
          } catch (e) {
            fail((e as Error).message)
          } finally {
            busy(false)
          }
        }}
      >
        {isReset ? (
          <>
            <Field
              label="Account email"
              type="email"
              placeholder="Enter account email"
              name="email"
              value={challenge?.email ?? email}
              readOnly={Boolean(challenge?.email)}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Field
              label="Reset code"
              name="token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
            <ResetPasswordFields mismatch={mismatch} />
          </>
        ) : (
          <Field
            label="Account email"
            type="email"
            placeholder="Enter account email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        )}
        {error && !mismatch && <span role="alert">{error}</span>}
        <Button full size="lg" disabled={pending}>
          {isReset ? 'Reset password' : 'Send reset link'}
        </Button>
      </form>
    </>
  )
}
