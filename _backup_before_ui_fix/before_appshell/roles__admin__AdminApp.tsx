import { useState } from 'react'
import {
  Bell,
  ChevronDown,
  CircleHelp,
  FileText,
  Gift,
  Home,
  Layers,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  Settings,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react'
import { Logo } from '../../shared/components/Logo'
import { Avatar } from '../../shared/components/Avatar'
import { type AdminPage, AdminDashboard, EnvironmentalImpact, UsersStaff, BoothsAdmin, AdminBatches, RewardsAdmin, ReportsAdmin } from './components'

export function AdminApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<AdminPage>('Dashboard')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [profileMenu, setProfileMenu] = useState(false)
  const [toast, setToast] = useState('')
  const menu: { label: AdminPage; icon: typeof Home }[] = [
    { label: 'Dashboard', icon: Home }, { label: 'Environmental Impact', icon: Leaf }, { label: 'Users & Staff', icon: Users },
    { label: 'Booths', icon: MapPin }, { label: 'Recycling Batches', icon: Layers }, { label: 'Rewards', icon: Gift }, { label: 'Reports', icon: FileText },
  ]
  const navigate = (next: AdminPage) => { setPage(next); setMobileMenu(false); window.scrollTo({ top: 0 }) }
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }
  return <div className="app-shell admin-shell">
    <aside className={`sidebar ${mobileMenu ? 'sidebar--mobile-open' : ''}`}><div className="sidebar-head"><Logo /><button className="icon-button mobile-close" onClick={() => setMobileMenu(false)}><X /></button></div><div className="sidebar-role"><Avatar name="Sarah Tan" small /><span><strong>Sarah Tan</strong><small>System Administrator</small></span></div><nav className="side-nav">{menu.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => navigate(label)}><Icon /><span>{label}</span></button>)}</nav><div className="sidebar-bottom"><button><CircleHelp /><span>Admin guide</span></button><button><Settings /><span>System settings</span></button><button onClick={onSignOut}><LogOut /><span>Sign out</span></button></div></aside>
    {mobileMenu && <button className="mobile-overlay" onClick={() => setMobileMenu(false)} />}
    <div className="app-main"><header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" onClick={() => setMobileMenu(true)}><Menu /></button><div><p>APCycle Administration</p><h1>{page}</h1></div></div><div className="topbar-actions"><button className="icon-button bell-button"><Bell /><i>6</i></button><div className="dropdown-wrap"><button className="profile-button" onClick={() => setProfileMenu(!profileMenu)}><Avatar name="Sarah Tan" small /><span>Sarah Tan<small>Administrator</small></span><ChevronDown /></button>{profileMenu && <div className="dropdown profile-menu"><button><User /> Profile</button><button><Settings /> System settings</button><i /><button className="danger-text" onClick={onSignOut}><LogOut /> Sign out</button></div>}</div></div></header>
      <main className="dashboard admin-content">
        {page === 'Dashboard' && <AdminDashboard notify={notify} />}
        {page === 'Environmental Impact' && <EnvironmentalImpact />}
        {page === 'Users & Staff' && <UsersStaff notify={notify} />}
        {page === 'Booths' && <BoothsAdmin notify={notify} />}
        {page === 'Recycling Batches' && <AdminBatches notify={notify} />}
        {page === 'Rewards' && <RewardsAdmin notify={notify} />}
        {page === 'Reports' && <ReportsAdmin notify={notify} />}
      </main>
    </div>
    {toast && <div className="toast"><span><ShieldCheck />{toast}</span><button onClick={() => setToast('')}><X /></button></div>}
  </div>
}
