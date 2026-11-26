import { useState } from 'react'
import { useAppState } from '../../state/AppContext'
import { timeAgo } from '../../lib/format'
import {
  AlertTriangle,
  Award,
  Bell,
  BookOpen,
  ChevronDown,
  Gift,
  Home,
  Leaf,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  PackageCheck,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Trophy,
  User,
  X,
} from 'lucide-react'
import { Logo } from '../../shared/components/Logo'
import { Button } from '../../shared/components/Button'
import { Avatar } from '../../shared/components/Avatar'
import { Modal } from '../../shared/components/Modal'
import type { CampusPage } from '../../types/index'
import { CampusDashboard } from './pages/DashboardPage'
import { QueueScreen } from './pages/MyQrPage'
import { JoinQueueFlow } from './components/JoinQueueModal'
import { ItemsScreen } from './pages/MyItemsPage'
import { RewardsScreen } from './pages/RewardsPage'
import { LeaderboardScreen } from './pages/LeaderboardPage'
import { GuideScreen } from './pages/GuidePage'
import { ProfileScreen } from './pages/ProfilePage'
import { NOTIFICATION_ICONS, NotificationsScreen } from './pages/NotificationsPage'

export function CampusUserApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<CampusPage>('Dashboard')
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [profileMenu, setProfileMenu] = useState(false)
  const [notificationMenu, setNotificationMenu] = useState(false)
  const [joinFlow, setJoinFlow] = useState(false)
  const [inQueue, setInQueue] = useState(false)
  const { data, tier, unreadCount, markAllNotificationsRead, resetDemo, pending } = useAppState()
  const [resetOpen, setResetOpen] = useState(false)
  const [toast, setToast] = useState('')
  const menu: { label: CampusPage; icon: typeof Home }[] = [
    { label: 'Dashboard', icon: Home }, { label: 'My QR', icon: QrCode }, { label: 'My Items', icon: PackageCheck },
    { label: 'Rewards', icon: Gift }, { label: 'Leaderboard', icon: Trophy }, { label: 'Guide', icon: BookOpen },
  ]
  const navigate = (next: CampusPage) => { setPage(next); setMobileMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }
  return <div className="app-shell campus-shell">
    <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''} ${mobileMenu ? 'sidebar--mobile-open' : ''}`}>
      <div className="sidebar-head">{collapsed
        ? <button className="logo-expand" aria-label="Expand sidebar" onClick={() => setCollapsed(false)}><span className="logo-mark"><Leaf size={20} fill="currentColor" className="logo-expand-leaf" /><PanelLeftOpen size={18} className="logo-expand-icon" /></span></button>
        : <><Logo /><button className="sidebar-toggle" aria-label="Collapse sidebar" onClick={() => setCollapsed(true)}><PanelLeftClose size={18} /></button></>}<button className="icon-button mobile-close" onClick={() => setMobileMenu(false)}><X /></button></div>
      <div className="sidebar-role"><Avatar name="Michelle Lee" small />{!collapsed && <span><strong>Michelle Lee</strong><small><i className={`tier-dot tier-dot--${tier.name.toLowerCase()}`} />{tier.name} tier</small></span>}</div>
      <nav className="side-nav">{menu.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => navigate(label)}><Icon size={20} /><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom"><button className={page === 'Profile' ? 'active' : ''} onClick={() => navigate('Profile')}><User size={20} /><span>Profile</span></button><button className={page === 'Notifications' ? 'active' : ''} onClick={() => navigate('Notifications')}><Bell size={20} /><span>Notifications</span></button><button className="signout" onClick={onSignOut}><LogOut size={20} /><span>Sign out</span></button></div>
    </aside>
    {mobileMenu && <button className="mobile-overlay" onClick={() => setMobileMenu(false)} />}
    <div className="app-main">
      <header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" onClick={() => setMobileMenu(true)}><Menu /></button><span className="topbar-logo"><Logo /></span><div><p>APCycle</p><h1>{page}</h1></div></div>
        <div className="topbar-actions">
          <div className="dropdown-wrap"><button className="icon-button bell-button" onClick={() => { setNotificationMenu(!notificationMenu); setProfileMenu(false) }}><Bell size={21} />{unreadCount > 0 && <i>{unreadCount}</i>}</button>{notificationMenu && <div className="dropdown notifications"><div className="dropdown-title"><strong>Notifications</strong><button onClick={() => markAllNotificationsRead()}>Mark all read</button></div>{data.notifications.slice(0, 3).map((n) => { const Icon = n.severity === 'warning' ? AlertTriangle : NOTIFICATION_ICONS[n.type]; return <div className={`notification ${n.read ? '' : 'unread'}`} key={n.id}><span className="notif-icon"><Icon size={16} /></span><p><strong>{n.title}</strong><small>{n.body}</small><time>{timeAgo(n.createdAt)}</time></p></div> })}<button className="dropdown-footer" onClick={() => { navigate('Notifications'); setNotificationMenu(false) }}>View all notifications</button></div>}</div>
          <div className="dropdown-wrap"><button className="profile-button" onClick={() => { setProfileMenu(!profileMenu); setNotificationMenu(false) }}><Avatar name="Michelle Lee" small /><span>Michelle Lee</span><ChevronDown size={16} /></button>{profileMenu && <div className="dropdown profile-menu"><button onClick={() => { navigate('Profile'); setProfileMenu(false) }}><User size={17} /> Profile</button><button onClick={() => { navigate('Rewards'); setProfileMenu(false) }}><Award size={17} /> {data.user.availablePoints.toLocaleString()} points</button><i /><button className="demo-reset" onClick={() => { setProfileMenu(false); setResetOpen(true) }}><RotateCcw size={16} /> Reset demo data</button><button className="danger-text" onClick={onSignOut}><LogOut size={17} /> Sign out</button></div>}</div>
        </div>
      </header>
      <main className="dashboard campus-content">
        {page === 'Dashboard' && <CampusDashboard navigate={navigate} inQueue={inQueue} />}
        {page === 'My QR' && <QueueScreen inQueue={inQueue} setInQueue={setInQueue} startJoin={() => setJoinFlow(true)} />}
        {page === 'My Items' && <ItemsScreen />}
        {page === 'Rewards' && <RewardsScreen notify={notify} onEarnMore={() => navigate('Guide')} />}
        {page === 'Leaderboard' && <LeaderboardScreen />}
        {page === 'Guide' && <GuideScreen />}
        {page === 'Profile' && <ProfileScreen notify={notify} />}
        {page === 'Notifications' && <NotificationsScreen />}
      </main>
      <nav className="bottom-nav">{(['Dashboard', 'My Items', 'My QR', 'Rewards'] as CampusPage[]).map((label) => { const Icon = menu.find((m) => m.label === label)!.icon; return <button key={label} className={`${page === label ? 'active' : ''} ${label === 'My QR' ? 'bottom-nav-qr' : ''}`} onClick={() => navigate(label)}>{label === 'My QR' ? <i className="qr-fab"><Icon size={24} /></i> : <Icon size={21} />}<span>{label}</span></button> })}<button className={['Leaderboard', 'Guide', 'Profile'].includes(page) ? 'active' : ''} onClick={() => setMobileMenu(true)}><Menu size={21} /><span>More</span></button></nav>
    </div>
    <JoinQueueFlow open={joinFlow} onClose={() => setJoinFlow(false)} onComplete={() => { setInQueue(true); setPage('My QR'); notify('You’re in! We’ll let you know when it’s your turn at Booth A') }} />
    <Modal open={resetOpen} title="Reset demo data?" onClose={() => { if (!pending) setResetOpen(false) }} actions={<><Button variant="secondary" disabled={pending} onClick={() => setResetOpen(false)}>Cancel</Button><Button loading={pending} disabled={pending} onClick={async () => { await resetDemo(); setResetOpen(false); notify('Demo data reset to the starting state') }}>Reset demo data</Button></>}>
      <p className="confirm-copy">Points, reward stock, redemptions, points history and notifications go back to their starting values. This only affects this browser.</p>
    </Modal>
    {toast && <div className="toast"><span><ShieldCheck size={18} />{toast}</span><button onClick={() => setToast('')}><X size={16} /></button></div>}
  </div>
}
