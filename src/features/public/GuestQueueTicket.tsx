import { useState } from 'react'
import { Check } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import type { PublicBooth } from './booths'
import { btnBase, btnOutline, btnWide, subtitleClass } from './publicStyles'

export function QueueTicket({
  booth,
  onLeave,
  onHome,
}: {
  booth: PublicBooth
  onLeave: () => void
  onHome: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  return (
    <main className="flex-1 w-[min(600px,100%)] mx-auto pt-5 px-5 pb-[26px] max-[767px]:pt-[10px]">
      <button
        className="border-0 bg-transparent text-[#1479D6] p-0 pb-3 text-[13px] font-bold"
        onClick={onHome}
      >
        ‹ Back to home
      </button>
      <section className="bg-[#fff] border border-[#C9D5E2] rounded-[16px] p-5 text-center">
        <span className="inline-flex items-center gap-[5px] rounded-[20px] py-[5px] px-3 font-bold text-[12px] bg-[#E3F3E9] text-[#247B66]">
          <Check size={14} /> You joined the queue
        </span>
        <h1 className="text-[26px] leading-[1.2] mt-4 mb-[10px]">Your queue ticket</h1>
        <p className={`${subtitleClass} max-[767px]:mb-4`}>{booth.name}</p>
        <div className="py-[18px] px-[10px] bg-[linear-gradient(180deg,#24282F,#1479D6)] rounded-[13px] text-[#fff] min-h-[170px] flex flex-col items-center justify-center gap-[6px]">
          <span className="text-[#D5E5F7] text-[12px]">YOUR QUEUE NUMBER</span>
          <strong className="text-[64px] leading-[1.15]">#06</strong>
          <small className="text-[#D5E5F7] text-[12px]">Guest ticket · Booth {booth.id}</small>
        </div>
        <div className="mt-[18px] mb-4 bg-[#F2F6FB] border border-[#C9D5E2] rounded-[10px] grid grid-cols-2 py-3 [&>div+div]:border-l [&>div+div]:border-[#C9D5E2]">
          <div>
            <strong className="text-[27px] block">5</strong>
            <small className="block text-[#536474] text-[12px] mt-[5px]">People ahead</small>
          </div>
          <div>
            <strong className="text-[27px] block">~15 min</strong>
            <small className="block text-[#536474] text-[12px] mt-[5px]">Estimated wait</small>
          </div>
        </div>
        <div className="bg-[#E0EEFA] rounded-[9px] text-left p-3 text-[14px]">
          <strong>Please stay near the booth.</strong>
          <p className="text-[12px] text-[#536474] mt-[6px] mb-0 leading-[1.5]">
            Keep this page open to view your queue status. A collector will call your number.
          </p>
        </div>
        <p className="text-[#536474] text-center text-[12px] mt-2 mb-[14px]">
          Demo ticket — sample queue data, not live.
        </p>
        <button className={`${btnBase} ${btnOutline} ${btnWide}`} onClick={() => setConfirm(true)}>
          Leave queue
        </button>
      </section>
      <Modal
        open={confirm}
        title="Leave the queue?"
        onClose={() => setConfirm(false)}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Stay in queue
            </Button>
            <Button variant="danger" onClick={onLeave}>
              Leave queue
            </Button>
          </>
        }
      >
        <p>Your demo queue ticket will be removed.</p>
      </Modal>
    </main>
  )
}
