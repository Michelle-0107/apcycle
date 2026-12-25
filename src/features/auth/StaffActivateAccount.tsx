import { useState } from 'react'
import { api } from '@/services'
import { type Account } from '@/types'
import { Action, form, field, str } from '@/shared/components/Controls'
import type { Challenge } from '@/services/contract'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'
export function StaffActivateAccount({
  onLogin,
  back,
  challenge,
  initialEmail,
  initialToken,
}: {
  onLogin: (a: Account) => void
  back: () => void
  challenge?: Challenge
  initialEmail?: string
  initialToken?: string
}) {
  const [error, fail] = useState(''),
    [busy, set] = useState(false)
  const previewSkeleton = useSkeletonPreview()
  if (previewSkeleton) return <AuthFormSkeleton variant="activate" />
  return (
    <form
      className={form}
      onSubmit={async (e) => {
        e.preventDefault()
        set(true)
        const f = new FormData(e.currentTarget)
        try {
          onLogin(
            await api.auth.activate({
              email: str(f, 'email'),
              token: str(f, 'token'),
              password: String(f.get('password') ?? ''),
            }),
          )
        } catch (e) {
          fail((e as Error).message)
        } finally {
          set(false)
        }
      }}
    >
      <h2>{challenge ? 'Verify your APU email' : 'Activate staff account'}</h2>
      <label>
        Email
        <input
          className={field}
          type="email"
          required
          name="email"
          defaultValue={challenge?.email ?? initialEmail ?? ''}
          readOnly={!!challenge}
        />
      </label>
      {challenge?.demoToken && <strong>Mock email code · {challenge.demoToken}</strong>}
      <label>
        Verification code
        <input required name="token" defaultValue={initialToken ?? ''} className={field} />
      </label>
      {!challenge && (
        <label>
          New password
          <input required minLength={8} name="password" type="password" className={field} />
        </label>
      )}
      {error && <span role="alert">{error}</span>}
      <Action type="submit" disabled={busy}>
        {challenge ? 'Verify email' : 'Activate account'}
      </Action>
      <Action secondary onClick={back}>
        Back to sign in
      </Action>
    </form>
  )
}
