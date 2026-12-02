import { ChevronRight, ClipboardList, Clock } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { ItemIcon } from '@/shared/components/ItemIcon'
import { PageHeading } from '@/shared/components/PageHeading'

export function RepairsBoard({ onOpen }: { onOpen: () => void }) {
  const columns = [
    {
      title: 'In Repair',
      status: '4 items',
      colBg: 'bg-[#F3F7F5]',
      dotBg: 'bg-[var(--warning)]',
      items: [
        ['APC-00125', 'Dell XPS 13', 'Battery replacement', '3 days'],
        ['APC-00108', 'iPhone 11', 'Screen replacement', '5 days'],
        ['APC-00092', 'ASUS laptop', 'Power circuit', '7 days'],
      ],
    },
    {
      title: 'Repaired',
      status: '6 this month',
      colBg: 'bg-[#ebf7ed]',
      dotBg: 'bg-[var(--primary)]',
      items: [
        ['APC-00088', 'Samsung tablet', 'Quality check passed', '1 day'],
        ['APC-00076', 'HP Elitebook', 'SSD replaced', '2 days'],
      ],
    },
    {
      title: 'Failed',
      status: '2 this month',
      colBg: 'bg-[#f8eeee]',
      dotBg: 'bg-[var(--danger)]',
      items: [
        ['APC-00061', 'Acer monitor', 'Panel unavailable', '9 days'],
        ['APC-00055', 'Power bank', 'Unsafe cell damage', '4 days'],
      ],
    },
  ]
  return (
    <>
      <PageHeading variant="technician" title="Repairs" description="Keep track of repairs and get fixed items ready for a new owner." action={<Button variant="secondary" icon={<ClipboardList />}>Export repair log</Button>} />
      <div className="grid grid-cols-3 max-[900px]:grid-cols-1 gap-[15px] items-start">
        {columns.map((column) => (
          <div className={`p-[11px] rounded-[12px] min-h-[500px] max-[900px]:min-h-0 ${column.colBg}`} key={column.title}>
            <div className="min-h-[42px] px-1 flex justify-between items-center">
              <span className="flex items-center gap-[7px] text-[14px] font-bold">
                <i className={`w-2 h-2 rounded-full ${column.dotBg}`} />
                {column.title}
              </span>
              <small className="text-[var(--muted)] text-[13px]">{column.status}</small>
            </div>
            <div className="flex flex-col gap-[9px] max-[900px]:grid max-[900px]:grid-cols-2 max-[700px]:grid-cols-1">
              {column.items.map(([id, name, note, days]) => (
                <Card className="p-[13px] shadow-none" key={id}>
                  <div className="flex justify-between mb-[9px] [&_.item-icon]:w-[34px] [&_.item-icon]:h-[34px]">
                    <ItemIcon category={name.includes('laptop') || name.includes('XPS') || name.includes('Elite') ? 'Laptop' : name.includes('tablet') ? 'Tablet' : 'Mobile phone'} />
                    <button className="icon-button" onClick={onOpen}><ChevronRight /></button>
                  </div>
                  <small className="text-[var(--muted)] text-[13px]">{id}</small>
                  <h3 className="text-[14px] my-1">{name}</h3>
                  <p className="text-[var(--muted)] text-[13px] m-0 mb-[11px]">{note}</p>
                  <span className="flex items-center gap-[5px] pt-[10px] border-t border-[var(--border)] text-[#1E6A72] text-[13px] [&_svg]:w-[13px]">
                    <Clock /> {days} in repair
                  </span>
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
