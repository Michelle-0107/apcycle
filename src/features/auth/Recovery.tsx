import { useState } from 'react'
import { api } from '@/services'
import type { Challenge } from '@/services/contract'
import { Bell, ChevronLeft, ShieldCheck } from 'lucide-react'
import type { AuthView } from '@/types'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'

export function Recovery({
  view,
  onNavigate,
}: {
  view: AuthView
  onNavigate: (v: AuthView) => void
}) {
  const [challenge, set] = useState<Challenge>(),
    [error, fail] = useState(''),
    [pending, busy] = useState(false)
  const previewSkeleton = useSkeletonPreview()
  async function send(email: string) {
    busy(true)
    fail('')
    try {
      set(await api.auth.recover({ email }))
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
              If <strong>{challenge?.email}</strong> is registered, a reset code will arrive
              shortly. It expires in 15 minutes.{' '}
              {challenge?.demoToken && <strong>Mock code · {challenge.demoToken}</strong>}
            </>
          )}
        </p>
        <Button full size="lg" onClick={() => onNavigate(isSuccess ? 'login' : 'reset')}>
          {isSuccess ? 'Back to sign in' : 'Enter reset code'}
        </Button>
        {!isSuccess && (
          <button className="link-button" disabled={pending} onClick={() => send(challenge!.email)}>
            Send again
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    )
  return (
    <>
      <button className="back-link" onClick={() => onNavigate('login')}>
        <ChevronLeft size={17} /> Back to sign in
      </button>
      <div className="auth-heading auth-heading--left">
        <h2>{isReset ? 'Create new password' : 'Forgot your password?'}</h2>
        <p>
          {isReset
            ? 'Choose a strong password you haven’t used before.'
            : 'No worries. Enter your APU email and we’ll send you reset instructions.'}
        </p>
      </div>
      <form
        className="auth-form"
        onSubmit={async (e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          if (!isReset) return send(String(f.get('email')))
          if (f.get('password') !== f.get('confirm')) return fail('Passwords do not match.')
          busy(true)
          fail('')
          try {
            await api.auth.resetPassword({
              email: challenge!.email,
              token: String(f.get('token')),
              password: String(f.get('password')),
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
            <Field label="Reset code" name="token" required />
            <Field
              name="password"
              required
              minLength={8}
              label="New password"
              type="password"
              placeholder="Enter new password"
            />
            <Field
              label="Confirm new password"
              name="confirm"
              required
              type="password"
              placeholder="Enter password again"
            />
          </>
        ) : (
          <Field
            label="APU email"
            type="email"
            placeholder="Enter APU email"
            name="email"
            required
          />
        )}
        {error && <span role="alert">{error}</span>}
        <Button full size="lg" disabled={pending}>
          {isReset ? 'Reset password' : 'Send reset link'}
        </Button>
      </form>
    </>
  )
}
