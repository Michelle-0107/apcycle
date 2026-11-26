import { Button } from '../../../shared/components/Button'
import { Field } from '../../../shared/components/Field'
import { Modal } from '../../../shared/components/Modal'

export function BoothModal({ open, onClose, edit, notify }: { open: boolean; onClose: () => void; edit?: string; notify: (message: string) => void }) {
  return <Modal open={open} title={edit ? 'Edit booth' : 'Add booth'} onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => { notify(edit ? 'Booth details updated' : 'New booth added'); onClose() }}>Save booth</Button></>}>
    <div className="booth-form"><Field label="Booth name" defaultValue={edit || ''} placeholder="e.g. Booth D – Tech Centre" /><Field label="Location" defaultValue={edit ? 'APU Main Campus, Ground Floor' : ''} placeholder="Building and floor" /><div><Field label="Opening time" type="time" defaultValue="10:00" /><Field label="Closing time" type="time" defaultValue="17:00" /></div><label><span>Operating days</span><select><option>Monday – Friday</option><option>Monday, Wednesday, Friday</option><option>Custom schedule</option></select></label></div>
  </Modal>
}
