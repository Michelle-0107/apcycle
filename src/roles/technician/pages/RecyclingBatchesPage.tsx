import { useState } from 'react'
import { ChevronRight, Layers, PackageCheck, Plus, Weight, Trash2 } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { ItemIcon } from '@/shared/components/ItemIcon'
import { PageHeading } from '@/shared/components/PageHeading'

export function RecyclingBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState('BAT-2026-018')
  const [items, setItems] = useState([
    ['APC-2026-00094', 'Damaged keyboard', '0.8 kg'], ['APC-2026-00089', 'Cracked tablet', '0.5 kg'], ['APC-2026-00072', 'Old router', '0.4 kg'],
  ])
  const batches = [['BAT-2026-018', 'Small electronics', '24 items', '17.6 kg'], ['BAT-2026-021', 'Mixed devices', '11 items', '26.3 kg'], ['BAT-2026-024', 'Batteries', '38 items', '9.2 kg']]
  return (
    <>
      <PageHeading variant="technician" title="Recycling Batches" description="Organise recyclable items for certified partner collection." action={<Button icon={<Plus />}>Create batch</Button>} />
      <div className="grid grid-cols-[330px_1fr] max-[1120px]:grid-cols-[280px_1fr] max-[900px]:grid-cols-1 gap-[17px] items-start">
        <div className="flex flex-col gap-[9px] max-[900px]:grid max-[900px]:grid-cols-3 max-[700px]:grid-cols-1">
          <div className="batch-list-label flex justify-between items-center pt-0 px-1 pb-[5px] text-[var(--muted)] text-[13px] uppercase tracking-[0.7px] max-[900px]:col-span-full">
            <span>Open batches</span>
            <b className="w-[21px] h-[21px] grid place-items-center rounded-full text-[var(--primary)] bg-[var(--primary-light)]">3</b>
          </div>
          {batches.map(([id, name, count, weight]) => (
            <Card className={`overflow-hidden shadow-none ${selected === id ? 'border-2 border-[var(--primary)] bg-[#f8fcf9]' : ''}`} key={id}>
              <button
                className="w-full min-h-[92px] p-3 grid grid-cols-[auto_1fr_auto_auto] max-[900px]:grid-cols-[auto_1fr] items-center gap-[10px] border-0 bg-transparent text-[var(--text)] text-left max-[900px]:[&_.status]:hidden max-[900px]:[&>svg]:hidden [&>svg]:w-[15px] [&>svg]:text-[var(--muted)]"
                onClick={() => setSelected(id)}
              >
                <span className="w-[39px] h-[39px] grid place-items-center rounded-[9px] text-[var(--accent)] bg-[#e3f4f2] [&_svg]:w-[19px]">
                  <Layers />
                </span>
                <div className="flex flex-col gap-[3px]">
                  <small className="text-[var(--muted)] text-[13px]">{id}</small>
                  <strong className="text-[14px]">{name}</strong>
                  <p className="flex gap-[10px] mt-[3px] mb-0">
                    <span className="flex items-center gap-[3px] text-[var(--muted)] text-[13px] [&_svg]:w-[10px]">{count}</span>
                    <span className="flex items-center gap-[3px] text-[var(--muted)] text-[13px] [&_svg]:w-[10px]"><Weight /> {weight}</span>
                  </p>
                </div>
                <StatusBadge>Open</StatusBadge>
                <ChevronRight />
              </button>
            </Card>
          ))}
        </div>
        <Card className="overflow-hidden">
          <div className="py-[19px] px-[21px] max-[430px]:p-[15px] flex justify-between border-b border-[var(--border)]">
            <div>
              <small className="text-[var(--muted)] text-[13px]">{selected}</small>
              <h3 className="text-[17px] my-1">{batches.find((batch) => batch[0] === selected)?.[1]}</h3>
              <p className="text-[var(--muted)] text-[13px] m-0">Created by Technician Lim · 10 Nov 2025</p>
            </div>
            <StatusBadge>Open</StatusBadge>
          </div>
          <div className="grid grid-cols-2 gap-px bg-[var(--border)] border-b border-[var(--border)]">
            <div className="py-4 px-[21px] flex items-center gap-[10px] bg-[#f9faf9] text-[var(--primary)]">
              <PackageCheck />
              <span className="flex flex-col gap-[3px]">
                <strong className="text-[var(--text)] text-[15px]">{items.length + 21}</strong>
                <small className="text-[var(--muted)] text-[13px]">Items</small>
              </span>
            </div>
            <div className="py-4 px-[21px] flex items-center gap-[10px] bg-[#f9faf9] text-[var(--primary)]">
              <Weight />
              <span className="flex flex-col gap-[3px]">
                <strong className="text-[var(--text)] text-[15px]">17.6 kg</strong>
                <small className="text-[var(--muted)] text-[13px]">Total weight</small>
              </span>
            </div>
          </div>
          <div className="batch-items-head pt-[17px] px-5 pb-[11px] flex justify-between items-center">
            <div>
              <h4 className="text-[14px] m-0 mb-1">Items in this batch</h4>
              <p className="text-[var(--muted)] text-[13px] m-0">Add or remove items before closing the batch.</p>
            </div>
            <Button
              size="sm"
              icon={<Plus />}
              onClick={() => {
                setItems([...items, [`APC-2026-${String(130 + items.length).padStart(5, '0')}`, 'New recyclable item', '0.6 kg']])
                notify('Recyclable item added to batch')
              }}
            >
              Add item
            </Button>
          </div>
          <div className="batch-items">
            {items.map(([id, name, weight]) => (
              <div className="min-h-[65px] py-[9px] px-[18px] grid grid-cols-[auto_minmax(0,1fr)_84px_40px] max-[767px]:grid-cols-[minmax(0,1fr)_auto] max-[767px]:gap-2 max-[767px]:[&>:first-child]:hidden max-[767px]:[&_strong]:truncate max-[767px]:[&_small]:truncate items-center gap-[10px] border-t border-[var(--border)]" key={id}>
                <ItemIcon category="Computer Accessory" />
                <p className="flex flex-col gap-1 m-0">
                  <strong className="text-[13px]">{name}</strong>
                  <small className="text-[var(--muted)] text-[13px]">{id}</small>
                </p>
                <span className="text-[var(--muted)] text-[13px]">{weight}</span>
                <button className="icon-button text-[var(--danger)]" onClick={() => setItems(items.filter((item) => item[0] !== id))}>
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
          <div className="min-h-[55px] px-5 flex items-center justify-between border-t border-[var(--border)] text-[var(--muted)] text-[13px]">
            <span>Showing {items.length} of {items.length + 21} items</span>
            <Button variant="secondary">View all items</Button>
          </div>
        </Card>
      </div>
    </>
  )
}
