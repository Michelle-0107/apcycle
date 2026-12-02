import React, { useState } from 'react'
import {
  Eye,
  EyeOff,
} from 'lucide-react'
import type { Role, AuthView } from '@/types'
import { roleDetails } from '@/shared/config/roleDetails'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Checkbox } from '@/shared/components/Checkbox'

export function Login({ onNavigate, onLogin }: { onNavigate: (v: AuthView) => void; onLogin: (r: Role) => void }) {
  const [role, setRole] = useState<Role>('Campus User')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget as HTMLFormElement)
    if (!String(data.get('identity')).trim()) {
      setError('Please enter your APU ID or email address.')
      return
    }
    setLoading(true)
    window.setTimeout(() => onLogin(role), 650)
  }
  return (
    <>
      <div className="auth-heading">
        <h2>Welcome back</h2>
        <p>Sign in to continue to your APCycle account.</p>
      </div>
      <form onSubmit={submit} className="auth-form">
        <Field label="Email or APU ID" name="identity" placeholder="e.g. APU email" error={error} onChange={() => setError('')} />
        <Field
          label="Password"
          name="password"
          placeholder="Enter your password"
          type={showPassword ? 'text' : 'password'}
          defaultValue="password123"
          action={<button type="button" className="icon-button input-eye" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
        />
        <div className="form-row">
          <Checkbox label="Remember me" checked={remember} onChange={() => setRemember(!remember)} />
          <button type="button" className="link-button" onClick={() => onNavigate('forgot')}>Forgot password?</button>
        </div>
        <Button full size="lg" loading={loading}>Sign in</Button>
      </form>
      <div className="divider normal-case tracking-normal text-[14px] text-[var(--muted)]"><span>Demo access</span></div>
      <div className="role-switcher">
        <span>Sign in as:</span>
        <div className="role-grid">
          {(Object.keys(roleDetails) as Role[]).map((item) => {
            const Icon = roleDetails[item].icon
            return <button key={item} className={`h-auto min-h-[60px] max-[900px]:min-h-[56px] py-2 px-1 rounded-[var(--r-control,8px)] text-[13px] leading-[1.25] text-center ${role === item ? 'active bg-[var(--primary-light)] border-[var(--auth-action)] text-[var(--auth-action)]' : ''}`} onClick={() => setRole(item)}><Icon size={17} /><span>{item}</span></button>
          })}
        </div>
      </div>
      <p className="auth-switch">New to APCycle? <button onClick={() => onNavigate('register')}>Create an account</button></p>
    </>
  )
}
