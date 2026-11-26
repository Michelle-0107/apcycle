import { useState } from 'react'
import {
  Award,
  Bell,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Home,
  Layers,
  LogOut,
  Menu,
  ScanLine,
  Settings,
  ShieldCheck,
  User,
  Wrench,
  X,
} from 'lucide-react'
import { Logo } from '../../shared/components/Logo'
import { Avatar } from '../../shared/components/Avatar'
import { type TechnicianPage, AssessmentInbox, TechnicianScanner, ItemRecordSkeleton, AssessmentRecord, RepairsBoard, RecyclingBatches } from './components'

export function TechnicianApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<TechnicianPage>('Assessment Inbox')
  const [record, setRecord] = useState(false)
  const [loading, setLoading] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [profileMenu, setProfileMenu] = useState(false)
  const [toast, setToast] = useState('')
  const menu: { label: TechnicianPage; icon: typeof Home }[] = [{ label: 'Assessment Inbox', icon: ClipboardList }, { label: 'Scan Item', icon: ScanLine }, { label: 'Repairs', icon: Wrench }, { label: 'Recycling Batches', icon: Layers }]
  const navigate = (next: TechnicianPage) => { setPage(next); setRecord(false); setMobileMenu(false); window.scrollTo({ top: 0 }) }
  const openRecord = () => { setLoading(true); setRecord(false); window.setTimeout(() => { setLoading(false); setRecord(true) }, 650) }
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }
  return <div className="app-shell technician-shell">
    <aside className={`sidebar ${mobileMenu ? 'sidebar--mobile-open' : ''}`}><div className="sidebar-head"><Logo /><button className="icon-button mobile-close" onClick={() => setMobileMenu(false)}><X /></button></div><div className="sidebar-role"><Avatar name="Lim" small /><span><strong>Lim</strong><small>Assessment Technician</small></span></div><nav className="side-nav">{menu.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => navigate(label)}><Icon /><span>{label}</span></button>)}</nav><div className="sidebar-bottom"><button><CircleHelp /><span>Assessment rules</span></button><button><Settings /><span>Preferences</span></button><button onClick={onSignOut}><LogOut /><span>Sign out</span></button></div></aside>
    {mobileMenu && <button className="mobile-overlay" onClick={() => setMobileMenu(false)} />}
    <div className="app-main"><header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" onClick={() => setMobileMenu(true)}><Menu /></button><div><p>Technician workspace</p><h1>{record ? 'Item Record' : page}</h1></div></div><div className="topbar-actions"><button className="icon-button bell-button"><Bell /><i>4</i></button><div className="dropdown-wrap"><button className="profile-button" onClick={() => setProfileMenu(!profileMenu)}><Avatar name="Lim" small /><span>Lim<small>Technician</small></span><ChevronDown /></button>{profileMenu && <div className="dropdown profile-menu"><button><User /> Profile</button><button><Award /> 7 assessed today</button><i /><button className="danger-text" onClick={onSignOut}><LogOut /> Sign out</button></div>}</div></div></header>
      <main className="dashboard technician-content">
        {loading && <ItemRecordSkeleton />}
        {!loading && record && <AssessmentRecord onBack={() => { setRecord(false); setPage('Assessment Inbox') }} notify={notify} />}
        {!loading && !record && page === 'Assessment Inbox' && <AssessmentInbox onAssess={openRecord} onScan={() => navigate('Scan Item')} />}
        {!loading && !record && page === 'Scan Item' && <TechnicianScanner onScanned={openRecord} />}
        {!loading && !record && page === 'Repairs' && <RepairsBoard onOpen={openRecord} />}
        {!loading && !record && page === 'Recycling Batches' && <RecyclingBatches notify={notify} />}
      </main>
      <nav className="bottom-nav">{menu.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => navigate(label)}><Icon /><span>{label}</span></button>)}</nav>
    </div>
    {toast && <div className="toast"><span><ShieldCheck />{toast}</span><button onClick={() => setToast('')}><X /></button></div>}
  </div>
}
