import { campusEmail } from '@/lib/accountIdentity'
import { api, mockMode } from '@/services'
import type { Challenge } from '@/services/contract'
import type { Account } from '@/types'
import { VerifyEmail } from './VerifyEmail'
import React, { useState } from 'react'
import { ChevronLeft, Eye, EyeOff } from 'lucide-react'
import type { AuthView } from '@/types'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Checkbox } from '@/shared/components/Checkbox'
import { ProgressBar } from '@/shared/components/ProgressBar'
import { CenteredModal } from '@/shared/components/CenteredModal'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { AuthFormSkeleton } from './AuthFormSkeleton'

function getPasswordStrength(pw: string): { value: number; label: string; hint: string } {
  if (!pw) return { value: 0, label: 'None', hint: 'Use 8+ characters, a number and symbol' }
  let score = 0
  if (pw.length >= 8) score += 25
  if (pw.length >= 12) score += 15
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 20
  if (/\d/.test(pw)) score += 20
  if (/[^A-Za-z0-9]/.test(pw)) score += 20
  const value = Math.min(100, score)
  if (value < 40) return { value, label: 'Weak', hint: 'Use 8+ characters, a number and symbol' }
  if (value < 70) return { value, label: 'Fair', hint: 'Add uppercase, a number, or a symbol' }
  if (value < 90) return { value, label: 'Good', hint: 'Solid password strength' }
  return { value, label: 'Strong', hint: 'Strong password' }
}

export function Register({
  onNavigate,
  onLogin,
}: {
  onLogin: (a: Account) => void
  onNavigate: (v: AuthView) => void
}) {
  const [showPassword, setShowPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [terms, setTerms] = useState(false)
  const [policyTopic, setPolicyTopic] = useState<'terms' | 'privacy' | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [challenge, set] = useState<Challenge>(),
    [error, fail] = useState(''),
    [confirmError, setConfirmError] = useState(''),
    [busy, loading] = useState(false)
  const strength = getPasswordStrength(password)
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
    fail('')
    setConfirmError('')
    if (!terms) return
    const f = new FormData(e.currentTarget as HTMLFormElement)
    if (!campusEmail(String(f.get('email')))) {
      fail('Use an @mail.apu.edu.my or @apu.edu.my email address.')
      return
    }
    if (f.get('password') !== f.get('confirm')) {
      setConfirmError('Passwords do not match.')
      return
    }
    loading(true)
    try {
      set(
        await api.auth.register({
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
        <div className="col-span-full">
          <Field label="Full name" required name="name" placeholder="Enter your full name" />
        </div>
        <div className="col-span-full">
          <Field
            label="APU email"
            type="email"
            placeholder="Enter APU email"
            hint="Students use @mail.apu.edu.my. Campus staff use @apu.edu.my."
            name="email"
            required
            onChange={() => {
              if (error) fail('')
            }}
            error={error}
          />
        </div>
        <div className="col-span-full">
          <Field
            label="Password"
            required
            name="password"
            minLength={8}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              if (confirmError) setConfirmError('')
            }}
            type={showPassword ? 'text' : 'password'}
            placeholder="Create a strong password"
            action={
              <button
                type="button"
                className="icon-button input-eye"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            }
          />
          <div className="password-strength grid-cols-[110px_1fr]">
            <ProgressBar value={strength.value} />
            <span>
              {password ? (
                <>
                  <strong>{strength.label}</strong> · {strength.hint}
                </>
              ) : (
                strength.hint
              )}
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
            onChange={() => {
              if (confirmError) setConfirmError('')
            }}
            error={confirmError}
          />
        </div>
        <div className="col-span-full">
          <Checkbox
            checked={terms}
            onChange={() => setTerms(!terms)}
            label={
              <>
                I agree to APCycle’s{' '}
                <button
                  type="button"
                  className="inline-link"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setPolicyTopic('terms')
                  }}
                >
                  Terms of Use
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  className="inline-link"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setPolicyTopic('privacy')
                  }}
                >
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
      {policyTopic && (
        <CenteredModal
          title={policyTopic === 'terms' ? 'Terms of Use' : 'Privacy Policy'}
          onRequestClose={() => setPolicyTopic(null)}
          maxWidthCls="sm:max-w-[440px]"
          footer={
            <button
              type="button"
              onClick={() => setPolicyTopic(null)}
              className="h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[13px] font-semibold"
            >
              Close
            </button>
          }
        >
          <p className="m-0 text-[13.5px] leading-relaxed text-[#334155]">
            {policyTopic === 'terms'
              ? 'Items handed in and accepted at Atrium Booth A are non-returnable. Priority booking cancellations after cutoff or repeated queue skips may issue automated account strikes under the rolling 6-month policy.'
              : import.meta.env.VITE_DATA_MODE !== 'api' && mockMode
                ? 'Demo mode stores account records and verification challenges locally in this browser. No external email or personal data is transmitted.'
                : 'APCycle stores only your account code, name, email, drop-off history, and voucher records needed to operate the campus e-waste program.'}
          </p>
        </CenteredModal>
      )}
    </>
  )
}
