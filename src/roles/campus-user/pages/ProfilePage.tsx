import { useAppState } from '@/state/AppContext'
import {
  Mail,
  Medal,
  ShieldCheck,
  User,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Card } from '@/shared/components/Card'
import { Avatar } from '@/shared/components/Avatar'
import { PageHeading } from '@/shared/components/PageHeading'

export function ProfileScreen({ notify }: { notify: (message: string) => void }) {
  const { tier } = useAppState()
  const cardHeadClass =
    'section-heading justify-start gap-3 [&>div]:flex-1 [&>div]:min-w-0 [&>.button]:flex-none [&_h3]:m-0 max-[760px]:flex-nowrap max-[760px]:[&>.button]:h-8 max-[760px]:[&>.button]:px-[10px] max-[760px]:[&>.button]:w-auto'
  const headIconClass =
    'w-9 h-9 flex-[0_0_36px] grid place-items-center rounded-[var(--r-control,9px)] text-[var(--primary)] bg-[var(--primary-light)]'
  const fieldsClass =
    'grid grid-cols-2 gap-x-4 gap-y-[18px] pt-5 px-[22px] pb-[22px] max-[767px]:grid-cols-1 max-[767px]:p-4 max-[767px]:gap-[14px] [&_input:disabled]:text-[var(--muted)] [&_input:disabled]:bg-[#f7f8f7] [&_input:disabled]:cursor-not-allowed'

  return <div className="profile-page">
    <PageHeading title="Profile" />
    <div className="profile-stack">
      <Card className="profile-header"><Avatar name="Michelle Lee" /><div><h3>Michelle Lee</h3><p>TP089491</p></div><span className="tier-pill inline-flex items-center gap-[6px] py-[7px] px-[11px] text-[14px] font-semibold bg-[#f1f4f7] border border-[#b8c2cc] text-[#475569] [&_svg]:text-[#7b8794]"><Medal size={14} /> {tier.name} tier</span></Card>
      <div className="profile-forms flex flex-col gap-5">
        <Card><div className={cardHeadClass}><span className={headIconClass}><User size={18} /></span><div><h3>Personal information</h3></div><Button onClick={() => notify('Your profile is up to date')}>Save changes</Button></div><div className={fieldsClass}><div className="col-span-full max-[760px]:col-auto"><Field label="Full name" defaultValue="Michelle Lee" /></div><Field label="APU ID" defaultValue="TP089491" disabled /><Field label="APU email" defaultValue="TP089491@mail.apu.edu.my" disabled icon={<Mail size={16} />} /></div></Card>
        <Card><div className={cardHeadClass}><span className={headIconClass}><ShieldCheck size={18} /></span><div><h3>Password & security</h3></div><Button variant="secondary" onClick={() => notify('Password changed. You’re all set.')}>Update password</Button></div><div className={fieldsClass}><Field label="Current password" type="password" placeholder="Enter current password" /><Field label="New password" type="password" placeholder="At least 8 characters" /></div></Card>
      </div>
    </div>
  </div>
}
