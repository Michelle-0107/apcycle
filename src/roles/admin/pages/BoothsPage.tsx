import { useState } from 'react'
import { Clock, Edit3, MapPin, Plus, QrCode, Users } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { QRArt } from '@/shared/components/QRCode'
import { PageHeading } from '@/shared/components/PageHeading'
import { BoothModal } from '../components/BoothModal'
import { booths as publicBooths } from '@/features/public/booths'

export function BoothsAdmin({ notify }: { notify: (message: string) => void }) {
  const [modal, setModal] = useState(false)
  const [edit, setEdit] = useState('')
  const [active, setActive] = useState([true, true, true, false])
  const booths = publicBooths.map((b, index) => [b.name, b.location, `${b.days} · ${b.hours}`, ['3','0','1','0'][index]])
  return <>
    <PageHeading variant="admin" title="Booths" description="Configure collection locations, schedules, and QR access." action={<Button icon={<Plus />} onClick={() => { setEdit(''); setModal(true) }}>Add booth</Button>} />
    <div className="grid grid-cols-2 gap-[15px] max-[760px]:grid-cols-1">{booths.map(([name, location, hours, queue], index) => <Card className={`p-[18px] ${active[index] ? '' : 'opacity-[0.62] bg-[#f7f8f7]'}`} key={name}><div className="flex items-center gap-[11px] [&>span]:w-10 [&>span]:h-10 [&>span]:grid [&>span]:place-items-center [&>span]:rounded-[9px] [&>span]:text-[var(--primary)] [&>span]:bg-[var(--primary-light)] [&>div]:flex-1 [&_h3]:text-[14px] [&_h3]:m-0 [&_h3]:mb-1 [&_p]:text-[var(--muted)] [&_p]:text-[13px] [&_p]:m-0"><span><MapPin /></span><div><h3>{name}</h3><p>{location}</p></div><button className={`w-[38px] h-[22px] p-[2px] border-0 rounded-full ${active[index] ? 'bg-[var(--primary)]' : 'bg-[#cfd4d1]'}`} onClick={() => setActive(active.map((value, i) => i === index ? !value : value))}><i className={`block w-[18px] h-[18px] rounded-full bg-[#fff] transition-[transform,margin-left,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${active[index] ? 'translate-x-4' : ''}`} /></button></div><div className="flex gap-[22px] py-[15px] mt-[13px] border-y border-[var(--border)] max-[520px]:flex-col max-[520px]:gap-[9px] [&_span]:flex [&_span]:items-center [&_span]:gap-[6px] [&_span]:text-[var(--muted)] [&_span]:text-[13px] [&_svg]:w-[14px]"><span><Clock />{hours}</span><span><Users /> <strong>{queue}</strong> in queue</span></div><div className="flex items-center gap-3 py-[14px] [&>div]:w-[55px] [&>div]:h-[55px] [&>div]:p-1 [&>div]:border [&>div]:border-[var(--border)] [&>div]:rounded-[5px] [&_p]:flex [&_p]:flex-col [&_p]:gap-1 [&_p]:m-0 [&_strong]:text-[13px] [&_small]:text-[var(--muted)] [&_small]:text-[13px]"><div><QRArt /></div><p><strong>Booth QR code</strong><small>Scan to join this booth’s live queue</small></p></div><div className="flex gap-[7px] [&_.button:first-child]:flex-1"><Button variant="secondary" size="sm" icon={<QrCode />} onClick={() => notify(`Print preview opened for ${name}`)}>View / Print QR</Button><Button variant="ghost" size="sm" icon={<Edit3 />} onClick={() => { setEdit(name); setModal(true) }}>Edit</Button></div></Card>)}</div>
    <BoothModal open={modal} onClose={() => setModal(false)} edit={edit} notify={notify} />
  </>
}
