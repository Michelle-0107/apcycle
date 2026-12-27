import { acceptsCheckIn } from '@/lib/timeDisplay'
import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import {Monitor,Computer,Headphones,Recycle} from 'lucide-react'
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
import { useWorkspace } from '@/state/AppContext'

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
    excluded: ['Plain plastic/silicone phone cases without electronics'],
    prep: ['Sign out of iCloud/Google account', 'Factory reset the device', 'Remove SIM and SD cards', 'Back up any photos or files you want to keep', 'Flag wet, damaged, or swollen-battery phones to a collector for the Fireproof Box (exempt from data wipe)'],
  },
  Laptops: {
    icon: Laptop,
    included: ['Laptops and notebooks (any condition, including swollen batteries)', 'Original charger/power brick, if you still have it'],
    excluded: ['Laptop bags or sleeves (no electronics)'],
    prep: ['Sign out of iCloud/Google/Microsoft accounts', 'Factory reset or securely wipe the drive', 'Remove SIM/SD cards if present', 'Unpair Bluetooth accessories', 'Flag swollen or physically damaged batteries to a collector for Fireproof Box routing (exempt from data wipe)'],
  },
  Batteries: {
    icon: Zap,
    included: ['Power banks', 'Laptop and camera batteries', 'AA/AAA household batteries', 'Swollen, leaking, or damaged batteries (accepted into the Fireproof Box, exempt from data wipe)'],
    excluded: ['Non-electronic household items or chemical containers'],
    prep: ['Tape both terminals of loose batteries', 'Place in a clear bag so collectors can see them', 'Hand swollen, leaking, or damaged batteries directly to a collector for the Fireproof Box (do not drop into normal bins)'],
  },
  'Chargers & cables': {
    icon: Cable,
    included: ['Phone/laptop charging bricks', 'USB-A, USB-C, Lightning and micro-USB cables', 'Power strips and extension cords', 'Damaged, frayed, or cut cables and chargers'],
    excluded: ['Plain non-electronic straps, organizers, or bags'],
    prep: ['Coil cables neatly to avoid tangling', 'Bundle a charger with its matching device if dropping off together', 'Hand frayed or damaged cables directly to a collector'],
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
  const {
    data: { slots, booth },
  } = useWorkspace()
  const [open, setOpen] = useState('How to prepare your device')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const liveSlot = slots.find((s) => s.status === 'OPEN' || s.status === 'PAUSED')
  const accepted=[{n:'Laptop',i:Laptop,t:'Sign out & wipe drive'},{n:'Phone / Tablet',i:Smartphone,t:'Remove SIM & reset'},{n:'Battery / Powerbank',i:Zap,t:'Swollen/leaking OK (Fireproof Box)'},{n:'Charger / Cable',i:Cable,t:'Working or damaged cables accepted'},{n:'Audio / Accessory',i:Headphones,t:'Earbuds, watches'},{n:'Peripheral',i:MousePointer2,t:'Keyboards & mice'},{n:'Monitor',i:Monitor,t:'Protect the screen'},{n:'Desktop',i:Computer,t:'Back up your data'},{n:'E-Waste / Metal',i:Recycle,t:'Other electronics'}]
  const now = useAuthoritativeNow()
  const today = new Date(now + 8 * 3600000).getUTCDay()
  const booths: [string,string,number[]][]=[['Atrium Booth A','Mon, Wed, Fri · 09:00–11:00 / 15:00–17:00 MYT',[1,3,5]]]
  const accordions: Record<string, ReactNode> = {
    'How to prepare your device': <ol><li>Back up and securely wipe all personal data (hazardous battery items are exempt from data wipe).</li><li>Remove your SIM and memory cards.</li><li>Tape exposed battery terminals before drop-off.</li></ol>,
    'Battery safety': <p>Swollen, leaking, or damaged batteries are accepted. Place loose batteries in a clear bag, tape both terminals, and hand hazardous items directly to a collector for Fireproof Box routing (exempt from data wipe).</p>,
    'What happens to my item': <div className="lifecycle flex items-center gap-[6px] flex-wrap [&>span]:py-[6px] [&>span]:px-2 [&>span]:rounded-[var(--r-tag)] [&>span]:text-[var(--solder)] [&>span]:bg-[var(--primary-light)] [&>svg]:w-3"><span>Drop off</span><ChevronRight /><span>Assess</span><ChevronRight /><span>Repair / Reuse</span><ChevronRight /><span>Recycle</span></div>,
  }
const categories:Record<string,CategoryDetail>={
 Laptop:CATEGORY_DETAILS.Laptops,
 'Phone / Tablet':{...CATEGORY_DETAILS.Phones,included:[...CATEGORY_DETAILS.Phones.included,...CATEGORY_DETAILS.Tablets.included]},
 'Battery / Powerbank':CATEGORY_DETAILS.Batteries,
 'Charger / Cable':CATEGORY_DETAILS['Chargers & cables'],
 'Audio / Accessory':{...CATEGORY_DETAILS.Accessories,icon:Headphones,included:['Earbuds','Watches']},
 Peripheral:{...CATEGORY_DETAILS.Accessories,included:['Keyboards','Mice']},
 Monitor:{icon:Monitor,included:['Monitor'],excluded:['Large appliances and white goods'],prep:['Protect the screen']},
 Desktop:{icon:Computer,included:['Desktop computer'],excluded:['Medical equipment or contaminated devices'],prep:['Back up your data']},
 'E-Waste / Metal':{icon:Recycle,included:['Other electronics'],excluded:['Non-electronic household items'],prep:['Check with a collector before handover']}}
 const detail=activeCategory?categories[activeCategory]:null
  const DetailIcon = detail?.icon
  return <>
    
    <div className="policy-banner flex gap-[13px] py-4 px-[18px]  rounded-[10px] bg-[rgba(255,251,235,0.8)] border border-[rgba(253,230,138,0.8)] [&_svg]:flex-none [&_strong]:text-[14px] [&_p]:text-[13px] [&_p]:leading-[1.5] [&_p]:mt-1 [&_p]:mb-0"><AlertTriangle className="text-[#D97706]" /><div><strong className="text-[#92400E]">Non-returnable drop-off policy</strong><p className="text-[#78350F]">Once your item is accepted by a collector, it cannot be returned under any circumstances. Back up your data before handover.</p></div></div>
    <div className="grid grid-cols-[2fr_1fr] gap-[19px] max-[1050px]:grid-cols-1 max-[767px]:gap-[14px]">
      <div>
        <h3 className="text-[15px] m-0 mb-3">Accepted e-waste categories</h3>
        <div className="grid grid-cols-3 gap-[11px] max-[767px]:grid-cols-2 max-[767px]:gap-[10px]">{accepted.map(({ n, i: Icon, t }) => <Card key={n} className="group flex flex-row items-center gap-3 p-0 min-h-0 overflow-hidden transition-[border-color,box-shadow] duration-[180ms] ease-in-out hover:border-[#93C5FD] hover:shadow-[0_1px_6px_rgba(15,23,42,0.08)]">
          <button type="button" className="relative w-full flex flex-col items-start gap-2 py-[14px] px-4 max-[767px]:py-3 max-[767px]:px-[14px] min-h-0 border-0 bg-transparent cursor-pointer text-left rounded-[inherit] transition-colors duration-[180ms] ease-in-out hover:bg-[#F8FAFF]" onClick={() => setActiveCategory(n)} aria-haspopup="dialog">
            <span className="w-[39px] h-[39px] rounded-[9px] grid place-items-center text-[var(--primary)] bg-[var(--primary-light)] flex-none m-0 [&_svg]:w-[19px]"><Icon /></span>
            <div className="flex flex-col gap-[2px] min-w-0 flex-auto"><strong className="m-0 text-[13px]">{n}</strong>{t && <small className="text-xs text-[var(--muted)]">{t}</small>}</div>
            <ChevronRight className="absolute right-3 top-5 text-[#94A3B8] transition-[color,transform] duration-[180ms] ease-in-out group-hover:text-[#2563EB] group-hover:translate-x-[2px]" size={18} />
          </button>
        </Card>)}</div>
      </div>
      <Card className="p-[18px] !border-[#f0d7d7] [&_h3]:text-[var(--danger)] [&_h3]:text-[15px] [&_h3]:mb-[5px] [&_li]:text-[var(--muted)] [&_li]:text-[13px] [&_li]:leading-[1.65] [&_ul]:pl-[17px]">
        <h3>Not accepted</h3>
        <ul>
          <li>Household plastic / packaging</li>
          <li>Cardboard / paper boxes</li>
          <li>General household trash</li>
          <li>Non-electronic glass / metal</li>
          <li>Liquid / chemical containers</li>
          <li>Large appliances, white goods, medical equipment, or loose fluorescent lamps</li>
        </ul>
        <p className="mt-3 mb-0 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-900">
          Swollen, leaking, or damaged batteries and damaged cables <strong>are accepted</strong>. Hand hazardous batteries directly to a collector for the Fireproof Box (exempt from data wipe).
        </p>
      </Card>
    </div>
    <div className="grid grid-cols-[1.2fr_0.8fr] gap-[19px] mt-6 max-[767px]:grid-cols-1 max-[767px]:gap-[14px]">
      <div><h3 className="text-[15px] m-0 mb-3">Prepare for drop-off</h3><div className="border border-[var(--border)] rounded-[10px] overflow-hidden bg-[#fff] [&>div]:border-b [&>div]:border-[var(--border)] [&>div:last-child]:border-b-0 [&>div>button]:w-full [&>div>button]:h-12 [&>div>button]:px-[15px] [&>div>button]:flex [&>div>button]:justify-between [&>div>button]:items-center [&>div>button]:border-0 [&>div>button]:bg-[#fff] [&>div>button]:text-[var(--text)] [&>div>button]:text-[14px] [&>div>button]:font-semibold [&>div.open>button]:text-[var(--primary)] [&>div.open>button]:bg-[#fbfdfb] [&>div>button_svg]:w-4">{Object.entries(accordions).map(([title, content]) => <div className={open === title ? 'open' : ''} key={title}><button onClick={() => setOpen(open === title ? '' : title)}><span>{title}</span>{open === title ? <ChevronUp /> : <ChevronDown />}</button>{open === title && <div className="px-4 pb-[15px] pt-0 text-[var(--muted)] text-[13px] leading-[1.7] [&_ol]:m-0 [&_ol]:pl-[17px] [&_p]:m-0">{content}</div>}</div>)}</div></div>
      <div>
        <h3 className="text-[15px] m-0 mb-3">Booths &amp; scheduled hours</h3>
        <div className="flex flex-col gap-[9px] [&_.card]:p-3 [&_.card]:flex [&_.card]:items-center [&_.card]:gap-[10px] [&_.card>span:first-child]:w-9 [&_.card>span:first-child]:h-9 [&_.card>span:first-child]:grid [&_.card>span:first-child]:place-items-center [&_.card>span:first-child]:rounded-[8px] [&_.card>div]:flex-1 [&_.card>div]:flex [&_.card>div]:flex-col [&_.card>div]:gap-1 [&_strong]:text-[13px] [&_small]:text-[var(--muted)] [&_small]:text-[13px]">
          {booths.map(([name, hours, days]) => {
            const isScheduledToday = days.includes(today)
            const badge =
              liveSlot?.status === 'OPEN'
                ? { text: acceptsCheckIn(booth, now) ? 'Live now' : 'Check-in closed', cls: 'bg-[#DCFCE7] text-[#14532D]' }
                : liveSlot?.status === 'PAUSED'
                  ? { text: 'Paused', cls: 'bg-[#FEF3C7] text-[#92400E]' }
                  : isScheduledToday
                    ? { text: 'Scheduled today', cls: 'bg-[#EFF6FF] text-[#1D4ED8]' }
                    : { text: 'No shift today', cls: 'bg-[#F1F5F9] text-[#64748B]' }
            return (
              <Card key={name}>
                <span className={liveSlot?.status === 'OPEN' || isScheduledToday ? 'text-[var(--primary)] bg-[var(--primary-light)]' : 'bg-[#F1F5F9] text-[#94A3B8]'}><MapPin /></span>
                <div>
                  <strong>{name}</strong>
                  <small>{hours}</small>
                </div>
                <span className={`py-[3px] px-[9px] rounded-[6px] text-[12px] font-semibold whitespace-nowrap ${badge.cls}`}>
                  {badge.text}
                </span>
              </Card>
            )
          })}
        </div>
        <p className="mt-2 mb-0 text-[12px] text-[var(--muted)]">
          Hours above show the weekly schedule. Check Live Queue for real-time open or paused status.
        </p>
      </div>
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
