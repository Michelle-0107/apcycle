import { useState } from 'react'
import {
  AlertTriangle,
  Camera,
  Check,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Modal } from '../../../shared/components/Modal'

export function JoinQueueFlow({ open, onClose, onComplete }: { open: boolean; onClose: () => void; onComplete: () => void }) {
  const [step, setStep] = useState(1)
  const [understood, setUnderstood] = useState(false)
  const close = () => { setStep(1); setUnderstood(false); onClose() }
  return <Modal open={open} title={step === 1 ? 'Before you join' : step === 2 ? 'Scan the booth QR code' : 'You’re in the queue'} onClose={close}>
    {step === 1 && <div className="policy-step"><span className="policy-icon"><AlertTriangle /></span><h3>Non-returnable drop-off policy</h3><p>Items dropped off <mark>cannot be returned</mark> under any circumstances.</p><ul className="policy-points"><li><Check size={15} /> Back up and wipe your personal data</li><li><Check size={15} /> Ownership transfers once a collector accepts it</li></ul><label className={`policy-agree ${understood ? 'checked' : ''}`}><input type="checkbox" checked={understood} onChange={() => setUnderstood(!understood)} /><span className="policy-agree-box">{understood && <Check size={14} />}</span><span>I understand and agree to the non-returnable policy</span></label><Button full disabled={!understood} onClick={() => setStep(2)}>Continue to scanner</Button></div>}
    {step === 2 && <div className="scanner"><p className="scan-help">Point your camera at the QR code displayed at the booth.</p><div className="scanner-view"><Camera size={42} /><i /><span>Booth QR will fit inside this frame</span></div><Button full onClick={() => { setStep(3); onComplete() }}>Simulate scan</Button><button className="link-button">Enter booth code manually</button></div>}
    {step === 3 && <div className="join-success"><span><ShieldCheck /></span><h3>You joined the queue at Booth A</h3><p>You’re currently <strong>#3</strong>. We’ll let you know when it’s almost your turn.</p><Button full onClick={close}>Go to My QR</Button></div>}
  </Modal>
}
