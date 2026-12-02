import {
  Clock,
  Lightbulb,
  ScanLine,
  Users,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { QRArt } from '@/shared/components/QRCode'
import { PageHeading } from '@/shared/components/PageHeading'

export function QueueScreen({ inQueue, startJoin, startLeave }: { inQueue: boolean; startJoin: () => void; startLeave: () => void }) {
  return <>
    <div className="qr-page w-full max-w-[640px] min-[768px]:max-w-none min-[768px]:w-full min-[768px]:m-0 mx-auto min-h-[calc(100dvh-240px)] flex flex-col justify-center max-[767px]:min-h-0 max-[767px]:justify-start max-[767px]:[&_.page-heading--bare]:mb-3">
    <PageHeading title="My QR & Queue" description="Show this at any booth, or save your spot in the queue." />
    <div className="qr-queue-stack flex flex-col gap-7 max-w-none max-[767px]:gap-3">
      {inQueue
        ? <div className="queue-status queue-status--active flex items-center gap-[14px] py-[14px] pr-4 pl-[18px] bg-[#EFF6FF] border border-[#BFDBFE] rounded-[var(--r-panel)] max-[767px]:py-3 max-[767px]:pr-3 max-[767px]:pl-[14px] max-[767px]:gap-3 [&>p]:flex-1 [&>p]:min-w-0 [&>p]:m-0 [&>p]:flex [&>p]:flex-col [&>p]:gap-[2px] [&_strong]:block [&_strong]:text-[15px] [&_strong]:font-semibold [&_strong]:text-[var(--solder)] [&_strong]:leading-[1.4] max-[767px]:[&_strong]:text-[14px] [&_small]:inline-flex [&_small]:items-center [&_small]:gap-[5px] [&_small]:mt-[2px] [&_small]:text-[13px] [&_small]:font-normal [&_small]:text-[var(--muted)] [&_small]:leading-[1.4] [&_small]:whitespace-normal [&>.button]:flex-none max-[767px]:[&>.button]:px-3 max-[767px]:[&>.button]:text-[13px]" role="status">
            <span className="queue-status-icon w-9 h-9 flex-none rounded-full grid place-items-center bg-[#fff] text-[var(--board)] max-[767px]:w-8 max-[767px]:h-8"><span className="live-dot w-[10px] h-[10px] rounded-full bg-[#2563EB] shadow-[0_0_0_4px_rgba(37,99,235,0.18)] animate-[pulse-live_1.8s_infinite] flex-none" /></span>
            <p><strong>You’re <b className="queue-pos text-[18px] font-extrabold text-[#2563EB]">#3</b> at Booth A, Block E</strong><small><Clock size={13} /> About 6–8 min · 2 ahead of you</small></p>
            <Button variant="danger" size="sm" onClick={startLeave}>Leave queue</Button>
          </div>
        : <div className="queue-status flex items-center gap-[14px] py-[14px] pr-4 pl-[18px] bg-[#fff] border border-[var(--border)] rounded-[var(--r-panel)] max-[767px]:py-3 max-[767px]:pr-3 max-[767px]:pl-[14px] max-[767px]:gap-3 [&>p]:flex-1 [&>p]:min-w-0 [&>p]:m-0 [&>p]:flex [&>p]:flex-col [&>p]:gap-[2px] [&_strong]:block [&_strong]:text-[15px] [&_strong]:font-semibold [&_strong]:text-[var(--solder)] [&_strong]:leading-[1.4] max-[767px]:[&_strong]:text-[14px] [&_small]:inline-flex [&_small]:items-center [&_small]:gap-[5px] [&_small]:mt-[2px] [&_small]:text-[13px] [&_small]:font-normal [&_small]:text-[var(--muted)] [&_small]:leading-[1.4] [&_small]:whitespace-normal [&>.button]:flex-none max-[767px]:[&>.button]:px-3 max-[767px]:[&>.button]:text-[13px]" role="status">
            <span className="queue-status-icon w-9 h-9 flex-none rounded-full grid place-items-center bg-[var(--lichen)] text-[var(--board)] max-[767px]:w-8 max-[767px]:h-8"><Users size={18} /></span>
            <p><strong>You’re not in a queue</strong><small>Heading to a booth? Scan its QR code and we’ll hold your place.</small></p>
            <Button size="sm" icon={<ScanLine size={16} />} onClick={startJoin}>Join the queue</Button>
          </div>}
      <Card className="account-qr-card qr-pass !bg-[#EFF6FF] !border-[#BFDBFE] !pt-8 !px-6 !pb-[22px] text-center max-[767px]:!pt-5 max-[767px]:!px-4 max-[767px]:!pb-4 [&_h3]:text-[20px] [&_h3]:m-0 [&_h3]:mb-[2px] [&_h3]:text-[#0F172A] [&>p]:m-0 [&>p]:text-[15px] [&>p]:[font-variant-numeric:tabular-nums] [&>p]:tracking-[0.02em] [&>p]:text-[#475569]">
        <div className="large-qr w-[280px] h-[280px] p-[14px] mx-auto mt-0 mb-5 rounded-[16px] bg-[#FFFFFF] border-0 shadow-[0_4px_12px_rgba(15,23,42,0.06)] max-[767px]:w-[min(210px,56vw)] max-[767px]:h-[min(210px,56vw)] max-[767px]:mb-[14px]" aria-label="Your APCycle account QR code"><QRArt /></div>
        <h3>Michelle Lee</h3><p>TP089491</p>
        <small className="qr-tip inline-flex items-center gap-[6px] mt-[22px] text-[13px] text-[#64748B] [&_svg]:flex-none max-[767px]:mt-[14px]"><Lightbulb size={14} /> Tip: turn up your screen brightness for faster scanning</small>
      </Card>
    </div>
    </div>
  </>
}
