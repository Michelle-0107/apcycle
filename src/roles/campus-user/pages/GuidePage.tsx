import { useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Cable,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Laptop,
  MapPin,
  MousePointer2,
  Smartphone,
  Tablet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { PageHeading } from '@/shared/components/PageHeading'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'

interface CategoryDetail {
  icon: LucideIcon
  included: string[]
  excluded: string[]
  prep: string[]
}

const CATEGORY_DETAILS: Record<string, CategoryDetail> = {
  Phones: {
    icon: Smartphone,
    included: ['Smartphones (any condition)', 'Basic/feature phones', 'Phone SIM trays (left in device)'],
    excluded: ['Plain plastic/silicone phone cases without electronics', 'Phones that are wet or actively leaking chemicals'],
    prep: ['Sign out of iCloud/Google account', 'Factory reset the device', 'Remove SIM and SD cards', 'Back up any photos or files you want to keep'],
  },
  Laptops: {
    icon: Laptop,
    included: ['Laptops and notebooks (any condition)', 'Original charger/power brick, if you still have it'],
    excluded: ['Laptop bags or sleeves (no electronics)', 'Swollen or physically damaged batteries left inside — flag to a collector first'],
    prep: ['Sign out of iCloud/Google/Microsoft accounts', 'Factory reset or securely wipe the drive', 'Remove SIM/SD cards if present', 'Unpair Bluetooth accessories'],
  },
  Batteries: {
    icon: Zap,
    included: ['Power banks', 'Laptop batteries', 'Camera batteries', 'AA/AAA household batteries'],
    excluded: ['Swollen, leaking, or visibly damaged batteries dropped in loose/unsealed', 'Batteries taped to or still inside a device without warning a collector'],
    prep: ['Tape both terminals of loose batteries', 'Place in a clear bag so collectors can see them', 'Do not drop swollen/leaking batteries directly into standard bins — hand them to a collector in person'],
  },
  'Chargers & cables': {
    icon: Cable,
    included: ['Phone/laptop charging bricks', 'USB-A, USB-C, Lightning and micro-USB cables', 'Power strips and extension cords'],
    excluded: ['Cables cut or spliced for parts', 'Chargers with exposed, frayed wiring — hand these to a collector directly rather than leaving in a bin'],
    prep: ['Coil cables neatly to avoid tangling', 'Bundle a charger with its matching device if dropping off together'],
  },
  Accessories: {
    icon: MousePointer2,
    included: ['Wired/wireless earphones', 'Mice', 'Keyboards', 'USB flash drives', 'External hard drives', 'Routers'],
    excluded: ['Plain plastic/silicone phone cases without electronics', 'Non-electronic bags, straps, or stands'],
    prep: ['Wipe personal data from flash drives and external hard drives', 'Remove batteries from wireless mice/keyboards if removable', 'Reset routers to factory settings'],
  },
  Tablets: {
    icon: Tablet,
    included: ['Tablets and e-readers (any condition)', 'Tablet styluses/pens'],
    excluded: ['Plain cases or screen protectors without electronics', 'Tablets that are wet or actively leaking chemicals'],
    prep: ['Sign out of iCloud/Google account', 'Factory reset device', 'Remove SIM/SD cards', 'Back up any photos or files you want to keep'],
  },
}

export function GuideScreen() {
  const [open, setOpen] = useState('How to prepare your device')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const accepted = [{ n: 'Phones', i: Smartphone, t: 'Wipe data first' }, { n: 'Laptops', i: Laptop, t: 'Include charger if any' }, { n: 'Batteries', i: Zap, t: 'Tape terminals' }, { n: 'Chargers & cables', i: Cable, t: '' }, { n: 'Accessories', i: MousePointer2, t: '' }, { n: 'Tablets', i: Tablet, t: 'Wipe data first' }]
  const today = new Date().getDay()
  const booths: [string, string, number[]][] = [['Booth A – Block E', 'Mon–Fri · 10:00–17:00', [1, 2, 3, 4, 5]], ['Booth B – Atrium', 'Tue & Thu · 11:00–16:00', [2, 4]], ['Booth C – Library', 'Wed · 12:00–18:00', [3]]]
  const accordions: Record<string, ReactNode> = {
    'How to prepare your device': <ol><li>Back up and securely wipe all personal data.</li><li>Remove your SIM and memory cards.</li><li>Tape exposed battery terminals before drop-off.</li></ol>,
    'Battery safety': <p>Place loose batteries in a clear bag and tape both terminals. Tell a collector immediately if a battery is hot, leaking, or swollen.</p>,
    'What happens to my item': <div className="lifecycle flex items-center gap-[6px] flex-wrap [&>span]:py-[6px] [&>span]:px-2 [&>span]:rounded-[var(--r-tag)] [&>span]:text-[var(--solder)] [&>span]:bg-[var(--primary-light)] [&>svg]:w-3"><span>Drop off</span><ChevronRight /><span>Assess</span><ChevronRight /><span>Repair / Reuse</span><ChevronRight /><span>Recycle</span></div>,
  }
  const detail = activeCategory ? CATEGORY_DETAILS[activeCategory] : null
  const DetailIcon = detail?.icon
  return <>
    <PageHeading title="Disposal Guide" />
    <div className="policy-banner flex gap-[13px] py-4 px-[18px] mb-[23px] rounded-[10px] bg-[rgba(255,251,235,0.8)] border border-[rgba(253,230,138,0.8)] [&_svg]:flex-none [&_strong]:text-[14px] [&_p]:text-[13px] [&_p]:leading-[1.5] [&_p]:mt-1 [&_p]:mb-0"><AlertTriangle className="text-[#D97706]" /><div><strong className="text-[#92400E]">Non-returnable drop-off policy</strong><p className="text-[#78350F]">Once your item is accepted by a collector, it cannot be returned under any circumstances. Back up your data before handover.</p></div></div>
    <div className="grid grid-cols-[1.8fr_0.7fr] gap-[19px] max-[1050px]:grid-cols-1 max-[767px]:gap-[14px]">
      <div>
        <h3 className="text-[15px] m-0 mb-3">Accepted items</h3>
        <div className="grid grid-cols-3 gap-[11px] max-[767px]:grid-cols-2 max-[767px]:gap-[10px]">{accepted.map(({ n, i: Icon, t }) => <Card key={n} className="group flex flex-row items-center gap-3 p-0 min-h-0 overflow-hidden transition-[border-color,box-shadow] duration-[180ms] ease-in-out hover:border-[#93C5FD] hover:shadow-[0_1px_6px_rgba(15,23,42,0.08)]">
          <button type="button" className="w-full flex flex-row items-center gap-3 py-[14px] px-4 max-[767px]:py-3 max-[767px]:px-[14px] min-h-0 border-0 bg-transparent cursor-pointer text-left rounded-[inherit] transition-colors duration-[180ms] ease-in-out hover:bg-[#F8FAFF]" onClick={() => setActiveCategory(n)} aria-haspopup="dialog">
            <span className="w-[39px] h-[39px] rounded-[9px] grid place-items-center text-[var(--primary)] bg-[var(--primary-light)] flex-none m-0 [&_svg]:w-[19px]"><Icon /></span>
            <div className="flex flex-col gap-[2px] min-w-0 flex-auto"><strong className="m-0 text-[14px]">{n}</strong>{t && <small className="text-[13px] text-[var(--muted)]">{t}</small>}</div>
            <ChevronRight className="flex-none text-[#94A3B8] transition-[color,transform] duration-[180ms] ease-in-out group-hover:text-[#2563EB] group-hover:translate-x-[2px]" size={18} />
          </button>
        </Card>)}</div>
      </div>
      <Card className="p-[18px] !border-[#f0d7d7] [&_h3]:text-[var(--danger)] [&_h3]:text-[15px] [&_h3]:mb-[5px] [&_li]:text-[var(--muted)] [&_li]:text-[13px] [&_li]:leading-[1.65] [&_ul]:pl-[17px]"><h3>Not accepted</h3><ul><li>Non-electronic household items</li><li>Leaking or swollen batteries brought unsealed</li><li>Large appliances and white goods</li><li>Medical equipment or contaminated devices</li><li>Loose fluorescent lamps</li></ul></Card>
    </div>
    <div className="grid grid-cols-[1.2fr_0.8fr] gap-[19px] mt-6 max-[767px]:grid-cols-1 max-[767px]:gap-[14px]">
      <div><h3 className="text-[15px] m-0 mb-3">Prepare for drop-off</h3><div className="border border-[var(--border)] rounded-[10px] overflow-hidden bg-[#fff] [&>div]:border-b [&>div]:border-[var(--border)] [&>div:last-child]:border-b-0 [&>div>button]:w-full [&>div>button]:h-12 [&>div>button]:px-[15px] [&>div>button]:flex [&>div>button]:justify-between [&>div>button]:items-center [&>div>button]:border-0 [&>div>button]:bg-[#fff] [&>div>button]:text-[var(--text)] [&>div>button]:text-[14px] [&>div>button]:font-semibold [&>div.open>button]:text-[var(--primary)] [&>div.open>button]:bg-[#fbfdfb] [&>div>button_svg]:w-4">{Object.entries(accordions).map(([title, content]) => <div className={open === title ? 'open' : ''} key={title}><button onClick={() => setOpen(open === title ? '' : title)}><span>{title}</span>{open === title ? <ChevronUp /> : <ChevronDown />}</button>{open === title && <div className="px-4 pb-[15px] pt-0 text-[var(--muted)] text-[13px] leading-[1.7] [&_ol]:m-0 [&_ol]:pl-[17px] [&_p]:m-0">{content}</div>}</div>)}</div></div>
      <div><h3 className="text-[15px] m-0 mb-3">Booths & opening hours</h3><div className="flex flex-col gap-[9px] [&_.card]:p-3 [&_.card]:flex [&_.card]:items-center [&_.card]:gap-[10px] [&_.card>span:first-child]:w-9 [&_.card>span:first-child]:h-9 [&_.card>span:first-child]:grid [&_.card>span:first-child]:place-items-center [&_.card>span:first-child]:rounded-[8px] [&_.card>div]:flex-1 [&_.card>div]:flex [&_.card>div]:flex-col [&_.card>div]:gap-1 [&_strong]:text-[13px] [&_small]:text-[var(--muted)] [&_small]:text-[13px]">{booths.map(([name, hours, days]) => <Card key={name}><span className={days.includes(today) ? 'text-[var(--primary)] bg-[var(--primary-light)]' : 'bg-[#F1F5F9] text-[#94A3B8]'}><MapPin /></span><div><strong>{name}</strong><small>{hours}</small></div>{days.includes(today) ? <StatusBadge>Open</StatusBadge> : <span className="py-[3px] px-[9px] rounded-[6px] bg-[#F1F5F9] text-[#64748B] text-[13px] font-semibold">Closed</span>}</Card>)}</div></div>
    </div>
    <Modal
      open={!!activeCategory}
      title={activeCategory ?? ''}
      onClose={() => setActiveCategory(null)}
      actions={<Button onClick={() => setActiveCategory(null)}>Got it</Button>}
    >
      {detail && DetailIcon && <div className="flex flex-col gap-[18px] max-[767px]:gap-[14px]">
        <div className="flex items-center gap-3">
          <span className="w-[42px] h-[42px] rounded-full grid place-items-center flex-none text-[var(--primary)] bg-[var(--primary-light)]"><DetailIcon /></span>
          <strong className="text-[17px]">{activeCategory}</strong>
        </div>
        <div>
          <h4 className="m-0 mb-[10px] text-[14px] font-bold text-[var(--solder)]">What's included</h4>
          <ul className="list-none m-0 p-0 flex flex-wrap gap-2">{detail.included.map((item) => <li key={item} className="text-[13px] font-medium text-[#1E3A8A] bg-[#EFF6FF] border border-[#DBEAFE] rounded-[99px] py-[6px] px-3">{item}</li>)}</ul>
        </div>
        <div className="flex gap-[10px] py-[14px] px-4 rounded-[10px] bg-[rgba(255,251,235,0.8)] border border-[rgba(253,230,138,0.8)] text-[#78350F]">
          <AlertTriangle size={18} className="flex-none text-[#D97706] mt-[2px]" />
          <div>
            <strong className="block mb-[6px] text-[#92400E] text-[13px]">Not accepted / safety notes</strong>
            <ul className="m-0 pl-[18px] flex flex-col gap-1 text-[13px] leading-[1.5]">{detail.excluded.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </div>
        <div>
          <h4 className="m-0 mb-[10px] text-[14px] font-bold text-[var(--solder)]">Prep before drop-off</h4>
          <ol className="m-0 pl-5 flex flex-col gap-[6px] text-[14px] leading-[1.5] text-[var(--text)]">{detail.prep.map((item) => <li key={item}>{item}</li>)}</ol>
        </div>
      </div>}
    </Modal>
  </>
}
