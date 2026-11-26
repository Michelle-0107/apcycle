import { useAppState } from '../../../state/AppContext'
import {
  Mail,
  Medal,
  ShieldCheck,
  User,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Field } from '../../../shared/components/Field'
import { Card } from '../../../shared/components/Card'
import { Avatar } from '../../../shared/components/Avatar'
import { PageHeading } from '../../../shared/components/PageHeading'

export function ProfileScreen({ notify }: { notify: (message: string) => void }) {
  const { data, tier } = useAppState()
  return <div className="profile-page">
    <PageHeading title="Profile" />
    <div className="profile-stack">
      <Card className="profile-header"><Avatar name="Michelle Lee" /><div><h3>Michelle Lee</h3><p>TP089491</p></div><span className="tier-pill tier-pill--silver"><Medal size={14} /> {tier.name} tier</span></Card>
      <div className="profile-forms">
        <Card><div className="section-heading profile-card-head"><span className="profile-head-icon"><User size={18} /></span><div><h3>Personal information</h3></div><Button onClick={() => notify('Your profile is up to date')}>Save changes</Button></div><div className="profile-fields"><div className="grid-full"><Field label="Full name" defaultValue="Michelle Lee" /></div><Field label="APU ID" defaultValue="TP089491" disabled /><Field label="APU email" defaultValue="michelle.lee@mail.apu.edu.my" disabled icon={<Mail size={16} />} /></div></Card>
        <Card><div className="section-heading profile-card-head"><span className="profile-head-icon"><ShieldCheck size={18} /></span><div><h3>Password & security</h3></div><Button variant="secondary" onClick={() => notify('Password changed. You’re all set.')}>Update password</Button></div><div className="profile-fields"><Field label="Current password" type="password" placeholder="Enter current password" /><Field label="New password" type="password" placeholder="At least 8 characters" /></div></Card>
      </div>
    </div>
  </div>
}
