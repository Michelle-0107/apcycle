import { useState } from 'react'
import { ChevronRight, Plus, Search } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Field } from '@/shared/components/Field'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Modal } from '@/shared/components/Modal'
import { PageHeading } from '@/shared/components/PageHeading'
import { adminBatches } from '../data'
import { AdminBatchDetail } from '../components/AdminBatchDetail'

export function AdminBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<typeof adminBatches[number] | null>(null)
  const [create, setCreate] = useState(false)
  if (selected) return <AdminBatchDetail batch={selected} onBack={() => setSelected(null)} notify={notify} />
  return <>
    <PageHeading variant="admin" title="Recycling Batches" description="Track recyclable inventory through certified partner collection." action={<Button icon={<Plus />} onClick={() => setCreate(true)}>Create batch</Button>} />
    <Card className="overflow-hidden"><div className="admin-data-toolbar min-h-[62px] py-[10px] px-4 flex items-center gap-[9px] max-[1050px]:items-stretch max-[1050px]:flex-wrap [&_.tabs]:self-stretch [&_.tabs]:mr-auto max-[1050px]:[&_.tabs]:w-full [&_.search-box]:max-w-[240px] max-[520px]:[&_.search-box]:max-w-none max-[520px]:[&_.search-box]:w-full [&>select]:h-9 [&>select]:px-[9px] [&>select]:border [&>select]:border-[var(--border)] [&>select]:rounded-[7px] [&>select]:text-[#475569] [&>select]:bg-[#fff] [&>select]:text-[13px] max-[520px]:[&>select]:flex-1"><label className="search-box"><Search /><input placeholder="Search batch code or recycler..." /></label><select><option>All statuses</option><option>Open</option><option>Scheduled</option><option>Picked Up</option><option>Completed</option></select><select><option>All recyclers</option><option>GreenTech Recycling</option><option>EcoCycle Malaysia</option></select></div><div className="table-wrap"><table><thead><tr><th>Batch code</th><th>Status</th><th>Items</th><th>Est. weight</th><th>Scheduled pickup</th><th>Recycler</th><th /></tr></thead><tbody>{adminBatches.map((batch) => <tr key={batch.code}><td><strong>{batch.code}</strong></td><td><StatusBadge>{batch.status}</StatusBadge></td><td>{batch.count}</td><td>{batch.weight}</td><td>{batch.pickup}</td><td>{batch.recycler}</td><td><Button size="sm" variant="ghost" onClick={() => setSelected(batch)}>View details <ChevronRight /></Button></td></tr>)}</tbody></table></div></Card>
    <Modal open={create} title="Create recycling batch" onClose={() => setCreate(false)} actions={<><Button variant="secondary" onClick={() => setCreate(false)}>Cancel</Button><Button onClick={() => { notify('Batch RB-2026-012 created'); setCreate(false) }}>Create batch</Button></>}><div className="grid grid-cols-2 gap-[14px] max-[520px]:grid-cols-1 [&>label]:flex [&>label]:flex-col [&>label]:gap-[7px] [&>label>span]:text-[#334155] [&>label>span]:text-[13px] [&>label>span]:font-semibold [&_select]:h-[45px] [&_select]:px-[10px] [&_select]:border [&_select]:border-[#CBD5E1] [&_select]:rounded-[8px] [&_select]:text-[var(--text)] [&_select]:bg-[#fff] [&_select]:text-[14px]"><div className="col-span-full max-[520px]:col-auto"><Field label="Batch name" placeholder="e.g. November small electronics" /></div><label><span>Material group</span><select><option>Mixed electronics</option><option>Batteries</option><option>Small accessories</option></select></label><Field label="Target pickup date" type="date" /></div></Modal>
  </>
}
