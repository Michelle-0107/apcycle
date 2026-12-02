import { useState } from 'react'
import { AlertTriangle, ArrowRightLeft, Check, ChevronDown, CircleHelp, ClipboardList, LogOut, Users } from 'lucide-react'
import { AppShell, useToast, type ShellNavItem } from '@/shared/components/AppShell'
import { type CollectorPage, type ReceiveStep, type ReceiveRow, type BoothStatus, type QueuePerson } from './types'
import { Modal } from '@/shared/components/Modal'
import { Button } from '@/shared/components/Button'
import { LiveQueueBoard } from './pages/LiveQueuePage'
import { ReceivingForm, SubmissionSuccess } from './pages/ReceiveItemsPage'
import { HandoverScreen } from './pages/HandoverPage'
import { CollectorHistory } from './pages/HistoryPage'

type CollectorKey = Exclude<CollectorPage, 'Receive Items'>
const NAV: ShellNavItem<CollectorKey>[] = [{ key: 'Live Queue', label: 'Live Queue', icon: Users }, { key: 'Handover', label: 'Handover', icon: ArrowRightLeft }, { key: 'History', label: 'History', icon: ClipboardList }]

export function CollectorApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<CollectorPage>('Live Queue')
  const [receiveStep, setReceiveStep] = useState<ReceiveStep>('form')
  const [activePerson, setActivePerson] = useState<QueuePerson | null>(null)
  const { toast, notify, clear } = useToast()
  const [result, setResult] = useState<{ count: number; rows: ReceiveRow[] }>({ count: 4, rows: [] })
  const [boothStatus, setBoothStatus] = useState<BoothStatus>('Open')
  const [boothMenuOpen, setBoothMenuOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [paused, setPaused] = useState(false)
  const navigate = (next: CollectorKey) => { setPage(next); window.scrollTo({ top: 0 }) }
  const startReceive = (person: QueuePerson) => { setActivePerson(person); setPage('Receive Items'); setReceiveStep('form'); window.scrollTo({ top: 0 }) }
  const backToQueue = () => { setPage('Live Queue'); setActivePerson(null); window.scrollTo({ top: 0 }) }
  const chooseBoothStatus = (status: BoothStatus) => {
    setBoothStatus(status)
    setBoothMenuOpen(false)
    setPaused(status === 'Paused')
    notify(status === 'Open' ? 'Booth is open for visitors' : status === 'Paused' ? 'Booth paused — let visitors know you\'ll be back' : 'Booth closed')
  }
  const togglePaused = () => chooseBoothStatus(paused ? 'Open' : 'Paused')
  const boothStatusClass = boothStatus === 'Open'
    ? 'text-[var(--primary)] bg-[var(--primary-light)]'
    : boothStatus === 'Paused'
      ? 'text-[#92610A] bg-[#FEF3C7] [&_.live-dot]:bg-current [&_.live-dot]:shadow-none'
      : 'text-[#475569] bg-[#E2E8F0] [&_.live-dot]:bg-current [&_.live-dot]:shadow-none'
  return <AppShell<CollectorKey>
    shellClass="collector-shell [&_.button--lg]:min-h-[50px]" mainClass="collector-content max-w-[1120px] mx-auto max-[1020px]:pb-[95px]"
    user={{ name: 'Ahmad', caption: 'Collector · Booth A' }}
    navItems={NAV}
    active={page === 'Receive Items' ? 'Live Queue' : page} onNavigate={navigate} onSignOut={onSignOut}
    topbarActions={<>
      <button className="h-[34px] px-3 inline-flex items-center gap-[6px] border-0 rounded-full text-[var(--muted)] bg-[#F1F5F9] text-[13px] font-semibold whitespace-nowrap hover:text-[var(--primary)] hover:bg-[var(--primary-light)]" aria-label="Open collector guide" onClick={() => setGuideOpen(true)}><CircleHelp size={15} /> Guide</button>
      <div className="dropdown-wrap">
      <button className={`h-[34px] px-[11px] max-[700px]:px-[9px] inline-flex items-center gap-[9px] max-[700px]:gap-[5px] rounded-[99px] text-[13px] max-[700px]:text-[0px] font-semibold whitespace-nowrap border-0 cursor-pointer max-[700px]:[&_svg]:w-[13px] ${boothStatusClass}`} onClick={() => setBoothMenuOpen(!boothMenuOpen)}>
        <span className="live-dot w-2 h-2 rounded-full bg-[#31a443] shadow-[0_0_0_5px_rgba(49,164,67,0.13)] animate-[pulse-live_1.8s_infinite] flex-none" /> Booth A · {boothStatus} <ChevronDown size={14} />
      </button>
      {boothMenuOpen && <div className="dropdown top-[calc(100%+6px)] right-0 w-[150px] p-1 border border-[rgba(226,232,240,0.8)] rounded-[12px] shadow-[0_10px_25px_-5px_rgba(15,23,42,0.08),0_4px_10px_-2px_rgba(15,23,42,0.04)]">
        {(['Open', 'Paused', 'Closed'] as BoothStatus[]).map((status) => <button key={status} className={`w-full min-h-[32px] py-[7px] px-[10px] my-[1px] flex items-center gap-[7px] border-0 outline-0 rounded-[8px] text-left text-[14px] font-medium text-[var(--text)] hover:bg-[#F8FAFC] ${boothStatus === status ? 'bg-[#F1F5F9]' : 'bg-transparent'}`} onClick={() => chooseBoothStatus(status)}>
          <span className={`w-2 h-2 rounded-full flex-none ${status === 'Open' ? 'bg-[#22C55E]' : status === 'Paused' ? 'bg-[#F59E0B]' : 'bg-[#64748B]'}`} />
          <span className="flex-1">{status}</span>
          {boothStatus === status && <Check size={14} className="flex-none text-[#2563EB]" />}
        </button>)}
      </div>}
      </div>
    </>}
    profileMenu={() => <button className="danger-text" onClick={onSignOut}><LogOut /> Sign out</button>}
    bottomNav={{ keys: ['Live Queue', 'Handover', 'History'] }}
    toast={toast} onToastClose={clear}
    overlays={<Modal open={guideOpen} title="Collector guide" onClose={() => setGuideOpen(false)} actions={<Button onClick={() => setGuideOpen(false)}>Got it</Button>}>
      <div>
        <section className="mb-4">
          <h4 className="text-[14px] m-0 mb-2 text-[var(--text)]">Receiving a visitor</h4>
          <ol className="m-0 pl-5 text-[var(--muted)] text-[14px] leading-[1.7] [&_li_strong]:text-[var(--text)]">
            <li><strong>Verify identity:</strong> Confirm the name or ID of the person currently shown as "Now serving" in the queue.</li>
            <li><strong>Inspect &amp; log:</strong> Tap <strong>Start receiving</strong>, then inspect and record each item's category, quantity, and condition.</li>
            <li><strong>Complete drop-off:</strong> Review the summary and submit to issue reward points.</li>
          </ol>
        </section>
        <section className="mb-4">
          <h4 className="text-[14px] m-0 mb-2 text-[var(--text)]">Cancelling a session</h4>
          <p className="text-[var(--muted)] text-[14px] leading-[1.6] m-0">If a visitor can't continue — they're unavailable, or the handover needs to stop for any reason — use <strong>Cancel Session</strong> on the Receive Items page. This sends them back to the queue without saving any items entered so far.</p>
        </section>
        <div className="flex gap-[9px] items-start p-3 mb-4 rounded-[8px] text-[#92610A] bg-[#FEF3C7]"><AlertTriangle size={16} className="flex-none mt-[2px]" /><p className="text-[#92610A] m-0 text-[13px] leading-[1.5]">Swollen or leaking batteries: do not drop into standard bins. Isolate immediately and tape terminals.</p></div>
        <section className="mb-4">
          <h4 className="text-[14px] m-0 mb-2 text-[var(--text)]">Managing the queue</h4>
          <ul className="m-0 pl-5 text-[var(--muted)] text-[14px] leading-[1.7] [&_li_strong]:text-[var(--text)]">
            <li><strong>Visitor no-show:</strong> Tap <strong>Skip this visitor</strong> if they are not present when called.</li>
            <li><strong>Walk-ins:</strong> Use <strong>Add walk-in to queue</strong> on the Live Queue page to add someone without an account — they join at the back of the queue, never served out of turn.</li>
            <li><strong>Breaks &amp; handovers:</strong> Use <strong>Pause queue</strong> for short breaks, or switch the top bar status to <strong>Paused / Closed</strong> during shift handovers.</li>
          </ul>
        </section>
      </div>
    </Modal>}>
    {page === 'Live Queue' && <LiveQueueBoard onReceive={startReceive} notify={notify} paused={paused} onTogglePaused={togglePaused} />}
    {page === 'Receive Items' && activePerson && receiveStep === 'form' && <ReceivingForm person={activePerson} onBack={backToQueue} onReject={() => { notify(`${activePerson.name}'s session was cancelled`); backToQueue() }} onSubmit={(count, rows) => { setResult({ count, rows }); setReceiveStep('success') }} />}
    {page === 'Receive Items' && activePerson && receiveStep === 'success' && <SubmissionSuccess count={result.count} rows={result.rows} personName={activePerson.name} notify={notify} onNext={backToQueue} />}
    {page === 'Handover' && <HandoverScreen notify={notify} />}
    {page === 'History' && <CollectorHistory />}
  </AppShell>
}
