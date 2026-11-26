import { useState } from 'react'
import { UserX } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Modal } from '../../../shared/components/Modal'

export function RejectionModal({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: () => void }) {
  const [reason, setReason] = useState('Not e-waste')
  return <Modal open={open} title="Reject item on the spot" onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={onSubmit}>Record rejection</Button></>}>
    <div className="rejection-form"><span className="rejection-warning"><UserX /></span><p>Choose the main reason. This records the attempt without creating an item.</p><div className="reason-chips">{['Not e-waste', 'Hazardous/leaking', 'Too large', 'Other'].map((item) => <button className={reason === item ? 'active' : ''} key={item} onClick={() => setReason(item)}>{item}</button>)}</div><label><span>Collector note {reason !== 'Other' && '(optional)'}</span><textarea placeholder="Add useful details for the user or admin..." /></label></div>
  </Modal>
}
