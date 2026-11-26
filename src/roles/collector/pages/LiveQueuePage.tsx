import { ChevronDown, ChevronRight, Clock, MapPin, PackageCheck, SkipForward } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { Avatar } from '../../../shared/components/Avatar'
import { queuePeople } from '../data'
import { CollectorPageHeading } from '../components/CollectorPageHeading'

export function LiveQueueBoard({ onReceive, notify }: { onReceive: () => void; notify: (message: string) => void }) {
  return <>
    <CollectorPageHeading title="Live Queue" description="Who's waiting at your booth right now." right={<label className="booth-selector"><MapPin size={18} /><span><small>Active booth</small><select><option>Booth A – Block E</option><option>Booth B – Atrium</option></select></span><ChevronDown size={17} /></label>} />
    <Card className="queue-overview">
      <div><span className="live-dot" /><small>Live now</small></div>
      <strong>5</strong><h3>people waiting</h3><p>Average wait time: 7 minutes</p>
    </Card>
    <Card className="now-serving">
      <div className="now-label"><span>Now serving</span><small>Joined at {queuePeople[0].joined}</small></div>
      <div className="now-person"><Avatar name={queuePeople[0].name} /><div><h3>{queuePeople[0].name}</h3><p>{queuePeople[0].id} · Student · Silver tier</p></div><span className="position-chip">#1</span></div>
      <div className="now-actions"><Button size="lg" icon={<PackageCheck size={20} />} onClick={onReceive}>Start receiving</Button><Button size="lg" variant="secondary" icon={<SkipForward size={20} />} onClick={() => notify('Michelle was moved to the end of the queue')}>Skip</Button></div>
    </Card>
    <div className="queue-list-heading"><div><h3>Up next</h3><p>4 people after the current visitor</p></div><Button size="lg" variant="secondary" onClick={onReceive}>Serve next <ChevronRight size={19} /></Button></div>
    <Card className="collector-queue-list">{queuePeople.slice(1).map((person, index) => <div key={person.id}><span className="queue-number">{index + 2}</span><Avatar name={person.name} small /><p><strong>{person.name}</strong><small>{person.id} · {person.role}</small></p><span className="joined-time"><small>Joined</small>{person.joined}</span><span className="waited-time"><Clock size={15} /> {person.waited}</span><button className="icon-button"><ChevronRight /></button></div>)}</Card>
  </>
}
