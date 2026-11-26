import { ChevronRight, ClipboardList, Clock } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { ItemIcon } from '../../../shared/components/ItemIcon'
import { TechnicianHeading } from '../components/TechnicianHeading'

export function RepairsBoard({ onOpen }: { onOpen: () => void }) {
  const columns = [
    { title: 'In Repair', status: '4 items', items: [['APC-00125', 'Dell XPS 13', 'Battery replacement', '3 days'], ['APC-00108', 'iPhone 11', 'Screen replacement', '5 days'], ['APC-00092', 'ASUS laptop', 'Power circuit', '7 days']] },
    { title: 'Repaired', status: '6 this month', items: [['APC-00088', 'Samsung tablet', 'Quality check passed', '1 day'], ['APC-00076', 'HP Elitebook', 'SSD replaced', '2 days']] },
    { title: 'Failed', status: '2 this month', items: [['APC-00061', 'Acer monitor', 'Panel unavailable', '9 days'], ['APC-00055', 'Power bank', 'Unsafe cell damage', '4 days']] },
  ]
  return <>
    <TechnicianHeading title="Repairs" description="Keep track of repairs and get fixed items ready for a new owner." action={<Button variant="secondary" icon={<ClipboardList />}>Export repair log</Button>} />
    <div className="repair-board">{columns.map((column) => <div className={`repair-column ${column.title.toLowerCase().replace(' ', '-')}`} key={column.title}><div className="repair-column-head"><span><i />{column.title}</span><small>{column.status}</small></div><div>{column.items.map(([id, name, note, days]) => <Card className="repair-item" key={id}><div><ItemIcon category={name.includes('laptop') || name.includes('XPS') || name.includes('Elite') ? 'Laptop' : name.includes('tablet') ? 'Tablet' : 'Mobile phone'} /><button className="icon-button" onClick={onOpen}><ChevronRight /></button></div><small>{id}</small><h3>{name}</h3><p>{note}</p><span><Clock /> {days} in repair</span></Card>)}</div></div>)}</div>
  </>
}
