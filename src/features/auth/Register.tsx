import { api } from '@/services'
import type { Challenge } from '@/services/contract'
import type { Account } from '@/types'
import { VerifyEmail } from './VerifyEmail'
import React, { useState } from 'react'
import { ChevronLeft, Eye } from 'lucide-react'
import type { AuthView } from '@/types'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Checkbox } from '@/shared/components/Checkbox'
import { ProgressBar } from '@/shared/components/ProgressBar'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'

export function Register({
  onNavigate,
  onLogin,
}: {
  onLogin: (a: Account) => void
  onNavigate: (v: AuthView) => void
}) {
  const [showPassword, setShowPassword] = useState(false)
  const [terms, setTerms] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [challenge, set] = useState<Challenge>(),
    [error, fail] = useState(''),
    [busy, loading] = useState(false)
  const previewSkeleton = useSkeletonPreview()
  if (previewSkeleton) return <AuthFormSkeleton variant="register" />
  if (challenge)
    return (
      <VerifyEmail
        challenge={challenge}
        onLogin={onLogin}
        back={() => onNavigate('login')}
      />
    )
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (!terms) return
    const f = new FormData(e.currentTarget as HTMLFormElement)
    if (f.get('password') !== f.get('confirm')) return fail('Passwords do not match.')
    loading(true)
    try {
      set(
        await api.auth.register({
          id: String(f.get('id')),
          name: String(f.get('name')),
          email: String(f.get('email')),
          password: String(f.get('password')),
        }),
      )
    } catch (e) {
      fail((e as Error).message)
    } finally {
      loading(false)
    }
  }
  return (
    <>
      <button className="back-link" onClick={() => onNavigate('login')}>
        <ChevronLeft size={17} /> Back to sign in
      </button>
      <div className="auth-heading auth-heading--left">
        <h2>Create your account</h2>
        <p>Join APU’s e-waste recycling community.</p>
      </div>
      <form onSubmit={submit} className="auth-form form-grid">
        <Field
          label="APU ID"
          placeholder="e.g. TP089491"
          name="id"
          required
          hint="Your student or staff identification number"
        />
        <Field label="Full name" required name="name" placeholder="As shown on your APU ID" />
        <div className="col-span-full">
          <Field
            label="APU email"
            type="email"
            placeholder="Enter APU email"
            name="email"
            required
            error={error}
          />
        </div>
        <div className="col-span-full">
          <Field
            label="Password"
            required
            name="password"
            minLength={8}
            type={showPassword ? 'text' : 'password'}
            placeholder="Create a strong password"
            action={
              <button
                type="button"
                className="icon-button input-eye"
                onClick={() => setShowPassword(!showPassword)}
              >
                <Eye size={18} />
              </button>
            }
          />
          <div className="password-strength grid-cols-[110px_1fr]">
            <ProgressBar value={72} />
            <span>
              <strong>Good</strong> · Use 8+ characters, a number and symbol
            </span>
          </div>
        </div>
        <div className="col-span-full">
          <Field
            label="Confirm password"
            name="confirm"
            required
            type="password"
            placeholder="Enter password again"
          />
        </div>
        <div className="col-span-full">
          <Checkbox
            checked={terms}
            onChange={() => setTerms(!terms)}
            label={
              <>
                I agree to APCycle’s{' '}
                <button type="button" className="inline-link">
                  Terms of Use
                </button>{' '}
                and{' '}
                <button type="button" className="inline-link">
                  Privacy Policy
                </button>
                .
              </>
            }
          />
          {submitted && !terms && (
            <span className="field-error text-[var(--signal)] text-[13px] block mt-[5px] ml-[25px]">
              You must agree before creating an account.
            </span>
          )}
        </div>
        <div className="col-span-full">
          <Button loading={busy} full size="lg">
            Create account
          </Button>
        </div>
      </form>
      <p className="auth-switch">
        Already have an account? <button onClick={() => onNavigate('login')}>Sign in</button>
      </p>
    </>
  )
}
