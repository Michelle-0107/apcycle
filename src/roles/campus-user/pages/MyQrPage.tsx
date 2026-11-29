import { useState } from 'react'
import {
  Clock,
  Lightbulb,
  ScanLine,
  Users,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { Modal } from '../../../shared/components/Modal'
import { QRArt } from '../../../shared/components/QRCode'
import { PageHeading } from '../../../shared/components/PageHeading'

export function QueueScreen({ inQueue, setInQueue, startJoin }: { inQueue: boolean; setInQueue: (v: boolean) => void; startJoin: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return <>
    <div className="qr-page">
    <PageHeading title="My QR & Queue" description="Show this at any booth, or save your spot in the queue." />
    <div className="qr-queue-stack">
      {inQueue
        ? <div className="queue-status queue-status--active" role="status">
            <span className="queue-status-icon"><span className="live-dot" /></span>
            <p><strong>You’re <b className="queue-pos">#3</b> at Booth A, Block E</strong><small><Clock size={13} /> About 6–8 min · 2 ahead of you</small></p>
            <Button variant="secondary" size="sm" onClick={() => setConfirm(true)}>Leave queue</Button>
          </div>
        : <div className="queue-status" role="status">
            <span className="queue-status-icon"><Users size={18} /></span>
            <p><strong>You’re not in a queue</strong><small>Heading to a booth? Scan its QR code and we’ll hold your place.</small></p>
            <Button size="sm" icon={<ScanLine size={16} />} onClick={startJoin}>Join the queue</Button>
          </div>}
      <Card className="account-qr-card qr-pass">
        <div className="large-qr" aria-label="Your APCycle account QR code"><QRArt /></div>
        <h3>Michelle Lee</h3><p>TP089491</p>
        <small className="qr-tip"><Lightbulb size={14} /> Tip: turn up your screen brightness for faster scanning</small>
      </Card>
    </div>
    </div>
    <Modal open={confirm} title="Leave this queue?" onClose={() => setConfirm(false)} actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>Stay in queue</Button><Button variant="danger" onClick={() => { setInQueue(false); setConfirm(false) }}>Leave queue</Button></>}>
      <p className="confirm-copy">You’ll lose your current position and will need to scan the booth QR again to rejoin.</p>
    </Modal>
  </>
}
