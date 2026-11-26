import type { Role } from '../../../types/index'
import { Button } from '../../../shared/components/Button'
import { Field } from '../../../shared/components/Field'
import { Modal } from '../../../shared/components/Modal'
import { adminUsers } from '../data'

export function AccountModal({ open, onClose, edit, notify }: { open: boolean; onClose: () => void; edit?: typeof adminUsers[number] | null; notify: (message: string) => void }) {
  return <Modal open={open} title={edit ? 'Edit account' : 'Create account'} onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => { notify(edit ? 'Account updated' : 'Account created'); onClose() }}>{edit ? 'Save changes' : 'Create account'}</Button></>}>
    <div className="admin-modal-form"><Field label="Full name" defaultValue={edit?.name || ''} placeholder="Enter full name" /><Field label="APU ID" defaultValue={edit?.id || ''} placeholder="e.g. TP089491" /><div className="full"><Field label="APU email" type="email" defaultValue={edit?.email || ''} placeholder="name@apu.edu.my" /></div><label><span>Role</span><select defaultValue={edit?.role || 'Student'}><option>Student</option><option>Staff</option><option>Collector</option><option>Technician</option><option>Admin</option></select></label><label><span>Status</span><select defaultValue={edit?.status || 'Active'}><option>Active</option><option>Inactive</option></select></label></div>
  </Modal>
}
