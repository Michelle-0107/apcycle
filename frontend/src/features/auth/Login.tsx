import { validEmail } from '@/lib/accountIdentity'
import { api, mockMode } from '@/services'
import { ApiError } from '@/services/contract'
import type { Account } from '@/types'
import React, { useState } from 'react'
import { Eye, EyeOff, ShieldAlert } from 'lucide-react'
import type { Role, AuthView } from '@/types'
import { roleDetails } from '@/shared/config/roleDetails'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Checkbox } from '@/shared/components/Checkbox'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'

export function Login({
  onNavigate,
  onLogin,
}: {
  onNavigate: (v: AuthView) => void
  onLogin: (r: Account) => void
}) {
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [banned, setBanned] = useState(false)
  const [loading, setLoading] = useState(false)
  const previewSkeleton = useSkeletonPreview()
  if (previewSkeleton) return <AuthFormSkeleton variant="login" showDemoAccess={mockMode} />
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget as HTMLFormElement)
    const identity = String(data.get('identity') ?? '').trim().toLowerCase()
    if (!validEmail(identity)) {
      setError('Please enter a valid email address.')
      return
    }
    setLoading(true)
    try {
      const account = await api.auth.login({
        remember,
        identity,
        password: String(data.get('password')),
      })
      if (account.status === 'BANNED') {
        setBanned(true)
        setError('')
        try {
          await api.auth.logout()
        } catch {
          setError('We could not end your session. Please close this browser and try signing out again.')
        }
        return
      }
      onLogin(account)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ACCOUNT_BANNED') {
        setBanned(true)
        setError('')
      } else {
        setBanned(false)
        setError((e as Error).message)
      }
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <div className="auth-heading">
        <h2>Welcome back</h2>
        <p>Sign in to continue to your APCycle account.</p>
      </div>
      {banned && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#991B1B] flex items-start gap-2.5"
        >
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5 text-[#B91C1C]" />
          <div className="space-y-0.5">
            <strong className="block font-bold text-[#7F1D1D]">
              Account Permanently Banned
            </strong>
            <span>
              This account has been permanently banned due to policy violations or reaching 5
              strikes and can no longer sign in to APCycle. Bans do not auto-expire.
            </span>
          </div>
        </div>
      )}
      <form onSubmit={submit} className="auth-form">
        <Field
          label="Email"
          name="identity"
          type="email"
          autoComplete="email"
          placeholder="Enter your email address"
          required
          onInvalid={() => setError('Please enter a valid email address.')}
          error={error}
          onChange={() => {
            setError('')
            setBanned(false)
          }}
        />
        <Field
          label="Password"
          name="password"
          placeholder="Enter your password"
          type={showPassword ? 'text' : 'password'}
          required
          action={
            <button
              type="button"
              className="icon-button input-eye"
              onClick={() => setShowPassword(!showPassword)}
              aria-label="Toggle password"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          }
        />
        <div className="form-row">
          <Checkbox
            label="Remember me"
            checked={remember}
            onChange={() => setRemember(!remember)}
          />
          <button type="button" className="link-button" onClick={() => onNavigate('forgot')}>
            Forgot password?
          </button>
        </div>
        <Button full size="lg" loading={loading}>
          Sign in
        </Button>
      </form>
      {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && (
        <>
          <div className="divider normal-case tracking-normal text-[14px] text-[var(--muted)]">
            <span>Demo access</span>
          </div>
          <div className="role-switcher">
            <span>Sign in as:</span>
            <div className="role-grid">
              {(Object.keys(roleDetails) as Role[]).map((item) => {
                const Icon = roleDetails[item].icon
                return (
                  <button
                    key={item}
                    className="h-auto min-h-14 rounded-lg py-2 text-xs"
                    disabled={loading}
                    onClick={async () => {
                      setLoading(true)
                      try {
                        onLogin(
                          await api.auth.demo({
                            id: {
                              'Campus User': 'TP068419',
                              Collector: 'C01',
                              Technician: 'T01',
                              Admin: 'A01',
                            }[item],
                          }),
                        )
                      } catch (e) {
                        setError((e as Error).message)
                      } finally {
                        setLoading(false)
                      }
                    }}
                  >
                    <Icon size={17} />
                    <span>{item}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
      <p className="auth-switch">
        <button onClick={() => onNavigate('verify-email')}>Verify campus email</button>
        {' · '}
        <button onClick={() => onNavigate('activate')}>Activate staff account</button>
      </p>
      <p className="auth-switch">
        New to APCycle? <button onClick={() => onNavigate('register')}>Create an account</button>
      </p>
    </>
  )
}
