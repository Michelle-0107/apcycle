import { useState } from 'react'
import { api } from '@/services'
import { type Account } from '@/types'
import { Action, form, field, str } from '@/shared/components/Controls'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'
export function StaffActivateAccount({
  onLogin,
  back,
  initialEmail,
  initialToken,
}: {
  onLogin: (a: Account) => void
  back: () => void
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
        fail('')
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
      <h2>Activate staff account</h2>
      <label>
        Email
        <input
          className={field}
          type="email"
          required
          name="email"
          defaultValue={initialEmail ?? ''}
        />
      </label>
      <label>
        Verification code
        <input required name="token" defaultValue={initialToken ?? ''} className={field} />
      </label>
      <label>
        New password
        <input required minLength={8} name="password" type="password" className={field} />
      </label>
      {error && <span role="alert">{error}</span>}
      <Action type="submit" disabled={busy}>
        Activate account
      </Action>
      <Action secondary onClick={back}>
        Back to sign in
      </Action>
    </form>
  )
}
