import {
  ChevronRight,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '../../shared/components/Button'
import { Card } from '../../shared/components/Card'
import { QRDisplay } from '../../shared/components/QRCode'

export function SuccessScreen({ onDashboard }: { onDashboard: () => void }) {
  return (
    <div className="success-screen">
      <span className="success-check"><ShieldCheck size={30} /></span>
      <h2>You’re all set, Aisyah!</h2>
      <p>Your APCycle account is ready. Save your personal QR code for fast, contactless drop-offs.</p>
      <Card><p className="card-kicker">Your account QR code</p><QRDisplay /></Card>
      <Button full size="lg" onClick={onDashboard}>Go to dashboard <ChevronRight size={18} /></Button>
    </div>
  )
}
