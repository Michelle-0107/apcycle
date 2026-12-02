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
    <div className="booth-admin-grid">{booths.map(([name, location, hours, queue], index) => <Card className={`booth-admin-card ${active[index] ? '' : 'inactive'}`} key={name}><div className="booth-card-top"><span><MapPin /></span><div><h3>{name}</h3><p>{location}</p></div><button className={`toggle ${active[index] ? 'active' : ''}`} onClick={() => setActive(active.map((value, i) => i === index ? !value : value))}><i /></button></div><div className="booth-meta"><span><Clock />{hours}</span><span><Users /> <strong>{queue}</strong> in queue</span></div><div className="booth-qr-preview"><div><QRArt /></div><p><strong>Booth QR code</strong><small>Scan to join this booth’s live queue</small></p></div><div className="booth-card-actions"><Button variant="secondary" size="sm" icon={<QrCode />} onClick={() => notify(`Print preview opened for ${name}`)}>View / Print QR</Button><Button variant="ghost" size="sm" icon={<Edit3 />} onClick={() => { setEdit(name); setModal(true) }}>Edit</Button></div></Card>)}</div>
    <BoothModal open={modal} onClose={() => setModal(false)} edit={edit} notify={notify} />
  </>
}
