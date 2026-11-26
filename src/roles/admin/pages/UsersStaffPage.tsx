import { useState } from 'react'
import { AlertTriangle, ChevronRight, Edit3, Search, UserPlus, UserX } from 'lucide-react'
import type { Role } from '../../../types/index'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { Avatar } from '../../../shared/components/Avatar'
import { Modal } from '../../../shared/components/Modal'
import { Tabs } from '../../../shared/components/Tabs'
import { AdminHeading } from '../components/AdminHeading'
import { adminUsers } from '../data'
import { AccountModal } from '../components/AccountModal'

export function UsersStaff({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState('Campus Users')
  const [modal, setModal] = useState(false)
  const [edit, setEdit] = useState<typeof adminUsers[number] | null>(null)
  const [deactivate, setDeactivate] = useState<typeof adminUsers[number] | null>(null)
  const [search, setSearch] = useState('')
  const filtered = adminUsers.filter((user) => (tab === 'Campus Users' ? ['Student', 'Staff'].includes(user.role) : ['Collector', 'Technician', 'Admin'].includes(user.role)) && `${user.name} ${user.id}`.toLowerCase().includes(search.toLowerCase()))
  return <>
    <AdminHeading title="Users & Staff" description="Manage campus accounts and operational access." action={<Button icon={<UserPlus />} onClick={() => { setEdit(null); setModal(true) }}>Create account</Button>} />
    <Card className="admin-data-card"><div className="admin-data-toolbar"><Tabs tabs={['Campus Users', 'Staff']} active={tab} onChange={setTab} /><label className="search-box"><Search /><input placeholder="Search name or APU ID..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select><option>All roles</option><option>Student</option><option>Collector</option><option>Technician</option></select><select><option>All statuses</option><option>Active</option><option>Inactive</option></select></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>APU ID</th><th>Email</th><th>Role</th><th>Status</th><th>Points</th><th>Joined</th><th>Actions</th></tr></thead><tbody>{filtered.map((user) => <tr key={user.id}><td><span className="admin-user-cell"><Avatar name={user.name} small /><strong>{user.name}</strong></span></td><td>{user.id}</td><td>{user.email}</td><td><span className={`role-badge ${user.role.toLowerCase()}`}>{user.role}</span></td><td><span className={`account-status ${user.status.toLowerCase()}`}><i />{user.status}</span></td><td>{user.points}</td><td>{user.joined}</td><td><div className="row-actions"><button onClick={() => { setEdit(user); setModal(true) }}><Edit3 /> Edit</button><button className="danger" onClick={() => setDeactivate(user)}><UserX /> Deactivate</button></div></td></tr>)}</tbody></table></div><div className="pagination"><span>Showing {filtered.length} of {tab === 'Campus Users' ? 436 : 24} accounts</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div></Card>
    <AccountModal open={modal} onClose={() => setModal(false)} edit={edit} notify={notify} />
    <Modal open={!!deactivate} title="Deactivate this account?" onClose={() => setDeactivate(null)} actions={<><Button variant="secondary" onClick={() => setDeactivate(null)}>Cancel</Button><Button variant="danger" onClick={() => { notify(`${deactivate?.name} deactivated`); setDeactivate(null) }}>Deactivate account</Button></>}><div className="deactivate-copy"><AlertTriangle /><p><strong>{deactivate?.name}</strong> will no longer be able to sign in. Their historical records will be preserved and the account can be reactivated later.</p></div></Modal>
  </>
}
