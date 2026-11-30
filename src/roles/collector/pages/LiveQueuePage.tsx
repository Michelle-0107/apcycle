import { useState } from 'react'
import { CircleHelp, Plus, PackageCheck, PauseCircle, UserPlus } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { Avatar } from '../../../shared/components/Avatar'
import { Modal } from '../../../shared/components/Modal'
import { Field } from '../../../shared/components/Field'
import { queuePeople as initialQueue } from '../data'
import { CollectorPageHeading } from '../components/CollectorPageHeading'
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
      <CollectorPageHeading title="Live Queue" description="Who's waiting at your booth right now." />
      <Card className="now-serving"><p style={{ margin: 0, padding: '24px 0', textAlign: 'center', color: 'var(--muted)' }}>No one is waiting right now.</p></Card>
      <WalkInButton onClick={() => setWalkInOpen(true)} />
      <WalkInModal open={walkInOpen} onClose={() => setWalkInOpen(false)} onSubmit={addWalkIn} />
    </>
  }

  return <>
    <CollectorPageHeading title="Live Queue" description="Who's waiting at your booth right now." />
    <Card className="queue-overview">
      <div><span className="live-dot" /><small>Live now</small></div>
      <strong>{queue.length}</strong><h3>people waiting</h3><p>Average wait time: 7 minutes</p>
    </Card>
    <Card className="now-serving">
      <div className="now-label"><span>Now serving</span><small>Joined at {current.joined}</small></div>
      <div className="now-person">
        <Avatar name={current.name} />
        <div>
          <h3>{current.name}</h3>
          <p>{current.anonymous ? 'Walk-in · No account' : `${current.id} · ${current.role} · ${current.tier} tier`}</p>
        </div>
        <span className="position-chip">#1</span>
      </div>
      <div className="now-actions">
        <Button size="lg" icon={<PackageCheck size={20} />} onClick={() => onReceive(current)}>Start receiving</Button>
        <SkipAction name={current.name} notify={notify} onSkip={() => setQueue([...queue.slice(1), current])} />
      </div>
    </Card>
    <div className="queue-list-heading">
      <div><h3>Up next</h3><p>{queue.length - 1} people after the current visitor</p></div>
      <Button size="md" variant="secondary" icon={<PauseCircle size={17} />} onClick={onTogglePaused}>{paused ? 'Resume queue' : 'Pause queue'}</Button>
    </div>
    <Card className="collector-queue-list">
      <table className="queue-table">
        <thead>
          <tr>
            <th className="queue-th queue-th--visitor">Visitor</th>
            <th className="queue-th queue-th--id">ID</th>
            <th className="queue-th queue-th--role">Role</th>
            <th className="queue-th queue-th--joined">Joined</th>
          </tr>
        </thead>
        <tbody>
          {queue.slice(1).map((person, index) => <tr key={`${person.name}-${index}`}>
            <td className="queue-td queue-td--visitor">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span className="queue-number">{index + 2}</span>
                <Avatar name={person.name} small />
                <strong className="queue-name">{person.name}</strong>
              </div>
            </td>
            <td className="queue-td queue-td--id">{!person.anonymous && person.id}</td>
            <td className="queue-td queue-td--role">
              <span className={`queue-role-pill queue-role-pill--${person.role.toLowerCase()}`}>{person.anonymous ? 'Walk-in' : person.role}</span>
            </td>
            <td className="queue-td queue-td--joined">{person.joined}</td>
          </tr>)}
        </tbody>
      </table>
    </Card>
    <WalkInButton onClick={() => setWalkInOpen(true)} />
    {paused && <p className="queue-paused-note"><CircleHelp size={14} /> New visitors can't join the queue while it's paused.</p>}
    <WalkInModal open={walkInOpen} onClose={() => setWalkInOpen(false)} onSubmit={addWalkIn} />
  </>
}

function WalkInButton({ onClick }: { onClick: () => void }) {
  return <button className="add-walkin-button" onClick={onClick}><Plus size={16} /> Add walk-in to queue</button>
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
    ? <Button size="sm" variant="ghost" className="skip-confirm" onClick={skip} onBlur={() => setConfirmSkip(false)}>Confirm skip?</Button>
    : <button className="skip-link" onClick={skip}>Skip this visitor</button>
}
