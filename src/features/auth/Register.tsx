import React, { useState } from 'react'
import {
  ChevronLeft,
  Eye,
} from 'lucide-react'
import type { AuthView } from '@/types'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Checkbox } from '@/shared/components/Checkbox'
import { ProgressBar } from '@/shared/components/ProgressBar'

export function Register({ onNavigate }: { onNavigate: (v: AuthView) => void }) {
  const [showPassword, setShowPassword] = useState(false)
  const [terms, setTerms] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (terms) onNavigate('register-success')
  }
  return (
    <>
      <button className="back-link" onClick={() => onNavigate('login')}><ChevronLeft size={17} /> Back to sign in</button>
      <div className="auth-heading auth-heading--left">
        <h2>Create your account</h2>
        <p>Join APU’s e-waste recycling community.</p>
      </div>
      <form onSubmit={submit} className="auth-form form-grid">
        <Field label="APU ID" placeholder="e.g. TP089491" defaultValue="TP089491" hint="Your student or staff identification number" />
        <Field label="Full name" placeholder="As shown on your APU ID" />
        <div className="col-span-full"><Field label="APU email" type="email" placeholder="Enter APU email" error={submitted ? 'Use your official APU email address.' : undefined} /></div>
        <div className="col-span-full">
          <Field label="Password" type={showPassword ? 'text' : 'password'} placeholder="Create a strong password" action={<button type="button" className="icon-button input-eye" onClick={() => setShowPassword(!showPassword)}><Eye size={18} /></button>} />
          <div className="password-strength grid-cols-[110px_1fr]"><ProgressBar value={72} /><span><strong>Good</strong> · Use 8+ characters, a number and symbol</span></div>
        </div>
        <div className="col-span-full"><Field label="Confirm password" type="password" placeholder="Enter password again" /></div>
        <div className="col-span-full">
          <Checkbox checked={terms} onChange={() => setTerms(!terms)} label={<>I agree to APCycle’s <button type="button" className="inline-link">Terms of Use</button> and <button type="button" className="inline-link">Privacy Policy</button>.</>} />
          {submitted && !terms && <span className="field-error text-[var(--signal)] text-[13px] block mt-[5px] ml-[25px]">You must agree before creating an account.</span>}
        </div>
        <div className="col-span-full"><Button full size="lg">Create account</Button></div>
      </form>
      <p className="auth-switch">Already have an account? <button onClick={() => onNavigate('login')}>Sign in</button></p>
    </>
  )
}
