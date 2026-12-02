import { useState } from 'react'
import { CircleHelp, Plus, PackageCheck, PauseCircle, UserPlus } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { Avatar } from '@/shared/components/Avatar'
import { Modal } from '@/shared/components/Modal'
import { Field } from '@/shared/components/Field'
import { queuePeople as initialQueue } from '../data'
import { PageHeading } from '@/shared/components/PageHeading'
import type { QueuePerson } from '../types'

export function LiveQueueBoard({
  onReceive,
  notify,
  paused,
  onTogglePaused,
}: {
  onReceive: (person: QueuePerson) => void
  notify: (message: string) => void
  paused: boolean
  onTogglePaused: () => void
}) {
  const [queue, setQueue] = useState<QueuePerson[]>(initialQueue)
  const [walkInOpen, setWalkInOpen] = useState(false)
  const current = queue[0]

  const addWalkIn = (name: string) => {
    const label = name.trim() || `Walk-in #${queue.length + 1}`
    setQueue([...queue, { name: label, id: '—', joined: 'Just now', waited: '0 min', role: 'Walk-in', tier: '—', anonymous: true }])
    setWalkInOpen(false)
    notify(`${label} was added to the end of the queue`)
  }

  if (!current) {
    return <>
      <PageHeading variant="collector" title="Live Queue" description="Who's waiting at your booth right now." />
      <Card className="now-serving bg-[#fff] border-2 border-[var(--board)] mt-[17px] py-[19px] px-[22px] max-[430px]:p-[15px]"><p style={{ margin: 0, padding: '24px 0', textAlign: 'center', color: 'var(--muted)' }}>No one is waiting right now.</p></Card>
      <WalkInButton onClick={() => setWalkInOpen(true)} />
      <WalkInModal open={walkInOpen} onClose={() => setWalkInOpen(false)} onSubmit={addWalkIn} />
    </>
  }

  const thBase = 'py-3 px-6 max-[430px]:py-[9px] max-[430px]:px-[10px] bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#94A3B8] text-[12px] font-bold uppercase tracking-[0.6px] text-left'
  const tdBase = 'py-[14px] px-6 min-h-[56px] max-[700px]:min-h-[78px] max-[430px]:py-[9px] max-[430px]:px-[10px] border-b border-[var(--border)] align-middle'

  return <>
    <PageHeading variant="collector" title="Live Queue" description="Who's waiting at your booth right now." />
    <Card className="queue-overview bg-[linear-gradient(135deg,#111C33,#203C6A)] min-h-[145px] py-[22px] px-[27px] max-[430px]:p-[19px] relative overflow-hidden border-0 after:hidden [&_h3]:!text-[#fff] [&_h3]:font-semibold [&_strong]:!text-[#fff] [&_p]:!text-[#CBD5E1] [&_small]:!text-[#CBD5E1]">
      <div className="flex items-center gap-[9px]"><span className="live-dot w-2 h-2 rounded-full animate-[pulse-live_1.8s_infinite] flex-none bg-[#8cf29b] shadow-[0_0_0_5px_rgba(140,242,155,0.18)]" /><small className="normal-case tracking-normal text-[13px] font-bold">Live now</small></div>
      <strong className="block mt-[14px] mr-2 text-[46px] leading-none tracking-[-2px]">{queue.length}</strong><h3 className="inline text-[19px]">people waiting</h3><p className="mt-[6px] mb-0 text-[13px]">Average wait time: 7 minutes</p>
    </Card>
    <Card className="now-serving bg-[#fff] border-2 border-[var(--board)] mt-[17px] py-[19px] px-[22px] max-[430px]:p-[15px]">
      <div className="flex justify-between items-center pb-[13px] border-b border-[#dfebe1]"><span className="text-[var(--primary)] uppercase text-[13px] font-bold tracking-[1px]">Now serving</span><small className="text-[var(--muted)] text-[13px]">Joined at {current.joined}</small></div>
      <div className="min-h-[84px] flex items-center gap-[13px] [&_.avatar]:w-12 [&_.avatar]:h-12">
        <Avatar name={current.name} />
        <div className="flex-1">
          <h3 className="text-[17px] m-0 mb-[5px]">{current.name}</h3>
          <p className="text-[var(--muted)] text-[14px] m-0">{current.anonymous ? 'Walk-in · No account' : `${current.id} · ${current.role} · ${current.tier} tier`}</p>
        </div>
        <span className="w-[42px] h-[42px] grid place-items-center rounded-full text-[#fff] bg-[var(--primary)] font-bold max-[430px]:hidden">#1</span>
      </div>
      <div className="flex items-center gap-[14px] max-[700px]:flex-col max-[700px]:items-stretch [&>.button:first-child]:flex-1">
        <Button size="lg" icon={<PackageCheck size={20} />} onClick={() => onReceive(current)}>Start receiving</Button>
        <SkipAction name={current.name} notify={notify} onSkip={() => setQueue([...queue.slice(1), current])} />
      </div>
    </Card>
    <div className="flex justify-between items-end mt-[25px] mb-[11px] max-[700px]:items-stretch max-[700px]:flex-col max-[700px]:gap-[11px]">
      <div><h3 className="text-[15px] m-0 mb-1">Up next</h3><p className="text-[var(--muted)] text-[13px] m-0">{queue.length - 1} people after the current visitor</p></div>
      <Button size="md" variant="secondary" icon={<PauseCircle size={17} />} onClick={onTogglePaused}>{paused ? 'Resume queue' : 'Pause queue'}</Button>
    </div>
    <Card className="overflow-hidden">
      <table className="w-full border-collapse table-fixed">
        <thead>
          <tr>
            <th className={`${thBase} w-[42%]`}>Visitor</th>
            <th className={`${thBase} w-[25%] pl-4 max-[430px]:pl-[10px] max-[430px]:text-[12px]`}>ID</th>
            <th className={`${thBase} w-[17%] pl-4 max-[430px]:pl-[10px] max-[430px]:text-[12px]`}>Role</th>
            <th className={`${thBase} w-[16%] text-right`}>Joined</th>
          </tr>
        </thead>
        <tbody>
          {queue.slice(1).map((person, index) => {
            const roleKey = person.role.toLowerCase()
            const rolePillColor = roleKey === 'student'
              ? 'text-[#1E40AF] bg-[#EEF2F7]'
              : roleKey === 'staff'
                ? 'text-[var(--accent)] bg-[#e2f6f3]'
                : roleKey === 'walk-in'
                  ? 'text-[#92610A] bg-[#FEF3C7]'
                  : 'text-[var(--muted)] bg-[#F1F5F9]'
            return <tr key={`${person.name}-${index}`} className={index === queue.length - 2 ? '[&_td]:border-b-0' : undefined}>
              <td className={`${tdBase} w-[42%] max-[430px]:[&_.avatar]:hidden`}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span className="flex-[0_0_32px] w-8 h-8 inline-grid place-items-center rounded-[8px] text-[var(--primary)] bg-[var(--primary-light)] text-[14px] font-bold">{index + 2}</span>
                  <Avatar name={person.name} small />
                  <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[14px] font-semibold text-[var(--text)] block">{person.name}</strong>
                </div>
              </td>
              <td className={`${tdBase} w-[25%] pl-4 max-[430px]:pl-[10px] text-[#475569] font-[ui-monospace,'SF_Mono',Menlo,Consolas,monospace] text-[13px] max-[430px]:text-[12px] tracking-[0.2px]`}>{!person.anonymous && person.id}</td>
              <td className={`${tdBase} w-[17%] pl-4 max-[430px]:pl-[10px] max-[430px]:text-[12px]`}>
                <span className={`inline-flex items-center py-[2px] px-[10px] max-[430px]:py-[1px] max-[430px]:px-[7px] rounded-[99px] text-[12px] max-[430px]:text-[11px] font-semibold whitespace-nowrap ${rolePillColor}`}>{person.anonymous ? 'Walk-in' : person.role}</span>
              </td>
              <td className={`${tdBase} w-[16%] text-right whitespace-nowrap text-[#64748B] text-[13px]`}>{person.joined}</td>
            </tr>
          })}
        </tbody>
      </table>
    </Card>
    <WalkInButton onClick={() => setWalkInOpen(true)} />
    {paused && <p className="flex items-center gap-[7px] mt-[11px] mb-0 text-[#92610A] text-[13px]"><CircleHelp size={14} /> New visitors can't join the queue while it's paused.</p>}
    <WalkInModal open={walkInOpen} onClose={() => setWalkInOpen(false)} onSubmit={addWalkIn} />
  </>
}

function WalkInButton({ onClick }: { onClick: () => void }) {
  return <button className="w-full min-h-[46px] mt-[14px] flex items-center justify-center gap-[7px] border border-dashed border-[var(--border)] rounded-[10px] text-[var(--muted)] bg-transparent text-[14px] font-semibold hover:text-[var(--primary)] hover:border-[#9bc6a2] hover:bg-[#f7fcf8] [&_svg]:w-4" onClick={onClick}><Plus size={16} /> Add walk-in to queue</button>
}

function WalkInModal({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: (name: string) => void }) {
  const [name, setName] = useState('')
  return <Modal open={open} title="Add walk-in to queue" onClose={onClose} actions={<Button icon={<UserPlus size={18} />} onClick={() => { onSubmit(name); setName('') }}>Add to end of queue</Button>}>
    <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 0 }}>For visitors without an account or phone on hand. They'll be placed at the <strong>back of the queue</strong> — not served immediately.</p>
    <Field label="Name (optional)" placeholder="e.g. Walk-in visitor" value={name} onChange={(e) => setName(e.target.value)} />
  </Modal>
}

function SkipAction({ name, notify, onSkip }: { name: string; notify: (message: string) => void; onSkip: () => void }) {
  const [confirmSkip, setConfirmSkip] = useState(false)
  const skip = () => {
    if (!confirmSkip) { setConfirmSkip(true); return }
    setConfirmSkip(false)
    onSkip()
    notify(`${name} was moved to the end of the queue`)
  }
  return confirmSkip
    ? <Button size="sm" variant="ghost" className="text-[var(--danger)] border border-[#efb5b5] bg-[#fff4f4] max-[700px]:self-center" onClick={skip} onBlur={() => setConfirmSkip(false)}>Confirm skip?</Button>
    : <button className="border-0 bg-transparent px-1 text-[var(--muted)] text-[14px] font-semibold underline decoration-transparent whitespace-nowrap hover:text-[var(--danger)] hover:decoration-current max-[700px]:self-center" onClick={skip}>Skip this visitor</button>
}
