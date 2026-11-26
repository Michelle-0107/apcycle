import { useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Field } from '../../../shared/components/Field'
import { Card } from '../../../shared/components/Card'
import { StatusBadge } from '../../../shared/components/StatusBadge'
import { Modal } from '../../../shared/components/Modal'
import { AdminHeading } from '../components/AdminHeading'
import { adminBatches } from '../data'
import { AdminBatchDetail } from '../components/AdminBatchDetail'

export function AdminBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<typeof adminBatches[number] | null>(null)
  const [create, setCreate] = useState(false)
  if (selected) return <AdminBatchDetail batch={selected} onBack={() => setSelected(null)} notify={notify} />
  return <>
    <AdminHeading title="Recycling Batches" description="Track recyclable inventory through certified partner collection." action={<Button icon={<Plus />} onClick={() => setCreate(true)}>Create batch</Button>} />
    <Card className="admin-data-card"><div className="admin-data-toolbar"><label className="search-box"><Search /><input placeholder="Search batch code or recycler..." /></label><select><option>All statuses</option><option>Open</option><option>Scheduled</option><option>Picked Up</option><option>Completed</option></select><select><option>All recyclers</option><option>GreenTech Recycling</option><option>EcoCycle Malaysia</option></select></div><div className="table-wrap"><table><thead><tr><th>Batch code</th><th>Status</th><th>Items</th><th>Est. weight</th><th>Scheduled pickup</th><th>Recycler</th><th /></tr></thead><tbody>{adminBatches.map((batch) => <tr key={batch.code}><td><strong>{batch.code}</strong></td><td><StatusBadge>{batch.status}</StatusBadge></td><td>{batch.count}</td><td>{batch.weight}</td><td>{batch.pickup}</td><td>{batch.recycler}</td><td><Button size="sm" variant="ghost" onClick={() => setSelected(batch)}>View details <ChevronRight /></Button></td></tr>)}</tbody></table></div></Card>
    <Modal open={create} title="Create recycling batch" onClose={() => setCreate(false)} actions={<><Button variant="secondary" onClick={() => setCreate(false)}>Cancel</Button><Button onClick={() => { notify('Batch RB-2026-012 created'); setCreate(false) }}>Create batch</Button></>}><div className="admin-modal-form"><div className="full"><Field label="Batch name" placeholder="e.g. November small electronics" /></div><label><span>Material group</span><select><option>Mixed electronics</option><option>Batteries</option><option>Small accessories</option></select></label><Field label="Target pickup date" type="date" /></div></Modal>
  </>
}
