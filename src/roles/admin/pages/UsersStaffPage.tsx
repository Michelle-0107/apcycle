import { useState } from 'react'
import { AlertTriangle, ChevronRight, Edit3, Search, UserPlus, UserX } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { Avatar } from '@/shared/components/Avatar'
import { Modal } from '@/shared/components/Modal'
import { Tabs } from '@/shared/components/Tabs'
import { PageHeading } from '@/shared/components/PageHeading'
import { adminUsers } from '../data'
import { AccountModal } from '../components/AccountModal'

export function UsersStaff({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState('Campus Users')
  const [modal, setModal] = useState(false)
  const [edit, setEdit] = useState<typeof adminUsers[number] | null>(null)
  const [deactivate, setDeactivate] = useState<typeof adminUsers[number] | null>(null)
  const [search, setSearch] = useState('')
  const filtered = adminUsers.filter((user) => (tab === 'Campus Users' ? ['Student', 'Staff'].includes(user.role) : ['Collector', 'Technician', 'Admin'].includes(user.role)) && `${user.name} ${user.id}`.toLowerCase().includes(search.toLowerCase()))
  const roleBadgeColor: Record<string, string> = {
    student: 'text-[var(--info)] bg-[#EEF2F7]',
    collector: 'text-[var(--accent)] bg-[#e2f6f3]',
    technician: 'text-[#1E40AF] bg-[#EEF2F7]',
    admin: 'text-[#1E40AF] bg-[#EEF2F7]',
  }
  return <>
    <PageHeading variant="admin" title="Users & Staff" description="Manage campus accounts and operational access." action={<Button icon={<UserPlus />} onClick={() => { setEdit(null); setModal(true) }}>Create account</Button>} />
    <Card className="overflow-hidden"><div className="admin-data-toolbar min-h-[62px] py-[10px] px-4 flex items-center gap-[9px] max-[1050px]:items-stretch max-[1050px]:flex-wrap [&_.tabs]:self-stretch [&_.tabs]:mr-auto max-[1050px]:[&_.tabs]:w-full [&_.search-box]:max-w-[240px] max-[520px]:[&_.search-box]:max-w-none max-[520px]:[&_.search-box]:w-full [&>select]:h-9 [&>select]:px-[9px] [&>select]:border [&>select]:border-[var(--border)] [&>select]:rounded-[7px] [&>select]:text-[#475569] [&>select]:bg-[#fff] [&>select]:text-[13px] max-[520px]:[&>select]:flex-1"><Tabs tabs={['Campus Users', 'Staff']} active={tab} onChange={setTab} /><label className="search-box"><Search /><input placeholder="Search name or APU ID..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select><option>All roles</option><option>Student</option><option>Collector</option><option>Technician</option></select><select><option>All statuses</option><option>Active</option><option>Inactive</option></select></div><div className="table-wrap"><table><thead><tr><th>Name</th><th>APU ID</th><th>Email</th><th>Role</th><th>Status</th><th>Points</th><th>Joined</th><th>Actions</th></tr></thead><tbody>{filtered.map((user) => { const roleSlug = user.role.toLowerCase(); const isActive = user.status.toLowerCase() === 'active'; return <tr key={user.id}><td><span className="flex items-center gap-2 [&_.avatar]:w-7 [&_.avatar]:h-7"><Avatar name={user.name} small /><strong>{user.name}</strong></span></td><td>{user.id}</td><td>{user.email}</td><td><span className={`role-badge ${roleSlug} inline-flex items-center gap-[5px] py-[5px] px-[7px] rounded-full text-[13px] font-semibold ${roleBadgeColor[roleSlug] || ''}`}>{user.role}</span></td><td><span className={`account-status ${user.status.toLowerCase()} inline-flex items-center gap-[5px] py-[5px] px-[7px] rounded-full text-[13px] font-semibold ${isActive ? 'text-[var(--primary)] bg-[var(--primary-light)]' : 'bg-[#f0f2f1]'}`}><i className={`w-[6px] h-[6px] rounded-full ${isActive ? 'bg-[var(--primary)]' : 'bg-[#9da39f]'}`} />{user.status}</span></td><td>{user.points}</td><td>{user.joined}</td><td><div className="flex gap-[5px] [&_button]:min-h-[31px] [&_button]:px-[7px] [&_button]:flex [&_button]:items-center [&_button]:gap-1 [&_button]:border [&_button]:border-[var(--border)] [&_button]:rounded-[6px] [&_button]:text-[#475569] [&_button]:bg-[#fff] [&_button]:text-[13px] [&_svg]:w-3"><button onClick={() => { setEdit(user); setModal(true) }}><Edit3 /> Edit</button><button className="!text-[var(--danger)] !border-[#f1cece]" onClick={() => setDeactivate(user)}><UserX /> Deactivate</button></div></td></tr> })}</tbody></table></div><div className="pagination"><span>Showing {filtered.length} of {tab === 'Campus Users' ? 436 : 24} accounts</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div></Card>
    <AccountModal open={modal} onClose={() => setModal(false)} edit={edit} notify={notify} />
    <Modal open={!!deactivate} title="Deactivate this account?" onClose={() => setDeactivate(null)} actions={<><Button variant="secondary" onClick={() => setDeactivate(null)}>Cancel</Button><Button variant="danger" onClick={() => { notify(`${deactivate?.name} deactivated`); setDeactivate(null) }}>Deactivate account</Button></>}><div className="flex gap-3 text-[var(--danger)] [&_svg]:flex-none [&_p]:text-[var(--muted)] [&_p]:text-[14px] [&_p]:leading-[1.6] [&_p]:m-0"><AlertTriangle /><p><strong>{deactivate?.name}</strong> will no longer be able to sign in. Their historical records will be preserved and the account can be reactivated later.</p></div></Modal>
  </>
}
