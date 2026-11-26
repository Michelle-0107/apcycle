import {
  Bell,
  ChevronLeft,
  ShieldCheck,
} from 'lucide-react'
import type { AuthView } from '../../types/index'
import { Button } from '../../shared/components/Button'
import { Field } from '../../shared/components/Field'

export function Recovery({ view, onNavigate }: { view: AuthView; onNavigate: (v: AuthView) => void }) {
  const isInbox = view === 'inbox'
  const isReset = view === 'reset'
  const isSuccess = view === 'reset-success'
  if (isInbox || isSuccess) return (
    <div className="simple-state">
      <span className="state-icon">{isSuccess ? <ShieldCheck size={30} /> : <Bell size={28} />}</span>
      <h2>{isSuccess ? 'Password updated' : 'Check your inbox'}</h2>
      <p>{isSuccess ? 'Your password has been reset successfully. You can now sign in with your new password.' : <>We sent password reset instructions to <strong>ai••••@mail.apu.edu.my</strong>. The link expires in 15 minutes.</>}</p>
      <Button full size="lg" onClick={() => onNavigate(isSuccess ? 'login' : 'reset')}>{isSuccess ? 'Back to sign in' : 'Open demo reset link'}</Button>
      {!isSuccess && <button className="link-button">Didn’t receive it? Send again</button>}
    </div>
  )
  return (
    <>
      <button className="back-link" onClick={() => onNavigate('login')}><ChevronLeft size={17} /> Back to sign in</button>
      <div className="auth-heading auth-heading--left">
        <h2>{isReset ? 'Create new password' : 'Forgot your password?'}</h2>
        <p>{isReset ? 'Choose a strong password you haven’t used before.' : 'No worries. Enter your APU email and we’ll send you reset instructions.'}</p>
      </div>
      <form className="auth-form" onSubmit={(e) => { e.preventDefault(); onNavigate(isReset ? 'reset-success' : 'inbox') }}>
        {isReset ? <>
          <Field label="New password" type="password" placeholder="Enter new password" />
          <Field label="Confirm new password" type="password" placeholder="Enter password again" />
        </> : <Field label="APU email" type="email" placeholder="name@mail.apu.edu.my" defaultValue="aisyah@mail.apu.edu.my" />}
        <Button full size="lg">{isReset ? 'Reset password' : 'Send reset link'}</Button>
      </form>
    </>
  )
}
