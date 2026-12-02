import { useState } from 'react'
import {
  AlertTriangle,
  Camera,
  Check,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Modal } from '@/shared/components/Modal'

export function JoinQueueFlow({ open, onClose, onComplete }: { open: boolean; onClose: () => void; onComplete: () => void }) {
  const [step, setStep] = useState(1)
  const [understood, setUnderstood] = useState(false)
  const close = () => { setStep(1); setUnderstood(false); onClose() }
  return <Modal open={open} title={step === 1 ? 'Before you join' : step === 2 ? 'Scan the booth QR code' : 'You’re in the queue'} onClose={close}>
    {step === 1 && <div className="text-center"><span className="w-14 h-14 mt-1 mx-auto mb-[14px] grid place-items-center rounded-full bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]/60 [&_svg]:w-6 [&_svg]:h-6"><AlertTriangle /></span><h3 className="text-[17px] mt-0 mb-[6px]">Non-returnable drop-off policy</h3><p className="text-[#334155] font-medium text-[14px] mt-0 mb-4">Items dropped off <mark className="bg-transparent text-[#DC2626] font-bold">cannot be returned</mark> under any circumstances.</p><ul className="list-none mt-0 mb-4 p-0 flex flex-col gap-2 text-left [&_li]:flex [&_li]:items-center [&_li]:gap-2 [&_li]:text-[14px] [&_li]:text-[#475569] [&_li_svg]:flex-none [&_li_svg]:text-[#16A34A]"><li><Check size={15} /> Back up and wipe your personal data</li><li><Check size={15} /> Ownership transfers once a collector accepts it</li></ul><label className={`relative flex items-center gap-[10px] p-[14px] mb-[14px] border rounded-[12px] cursor-pointer text-left text-[14px] text-[#334155] transition-[border-color,background-color] duration-150 select-none has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-[#93C5FD] has-[input:focus-visible]:outline-offset-2 ${understood ? 'border-[#2563EB] bg-[#EFF6FF]' : 'border-[#E2E8F0] hover:bg-[#F8FAFC]'}`}><input type="checkbox" className="absolute opacity-0 pointer-events-none" checked={understood} onChange={() => setUnderstood(!understood)} /><span className={`flex-[0_0_20px] w-5 h-5 rounded-[6px] border-[1.5px] grid place-items-center text-white transition-all duration-150 ${understood ? 'bg-[#2563EB] border-[#2563EB]' : 'border-[#CBD5E1] bg-white'}`}>{understood && <Check size={14} />}</span><span>I understand and agree to the non-returnable policy</span></label><Button full disabled={!understood} className="enabled:font-bold" onClick={() => setStep(2)}>Continue to scanner</Button></div>}
    {step === 2 && <div className="scanner"><p className="text-[var(--muted)] text-[14px] -mt-[5px] mb-0">Point your camera at the QR code displayed at the booth.</p><div className="scanner-view bg-[var(--solder)] !text-[#E2E8F0] [&>span]:!text-[#E2E8F0] [&>i]:bg-[var(--mint)] [&>i]:shadow-none"><Camera size={42} /><i /><span>Booth QR will fit inside this frame</span></div><Button full onClick={() => { setStep(3); onComplete() }}>Simulate scan</Button></div>}
    {step === 3 && <div className="join-success text-center [&>span]:w-[68px] [&>span]:h-[68px] [&>span]:grid [&>span]:place-items-center [&>span]:text-[var(--primary)] [&>span]:bg-[var(--primary-light)] [&>span]:rounded-full [&>span]:mt-2 [&>span]:mx-auto [&>span]:mb-4 [&>span_svg]:w-[31px] [&>span_svg]:h-[31px] [&_h3]:text-[18px] [&_p]:text-[var(--muted)] [&_p]:text-[14px] [&_p]:leading-[1.6] [&_p]:mb-5"><span><ShieldCheck /></span><h3>You joined the queue at Booth A</h3><p>You’re currently <strong>#3</strong>. We’ll let you know when it’s almost your turn.</p><Button full onClick={close}>Got it</Button></div>}
  </Modal>
}
