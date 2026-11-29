import { useState } from 'react'
import { useAppState } from '../../state/AppContext'
import { timeAgo } from '../../lib/format'
import { AlertTriangle, Award, Bell, BookOpen, Gift, Home, LogOut, PackageCheck, QrCode, RotateCcw, Trophy, User } from 'lucide-react'
import { Button } from '../../shared/components/Button'
import { Modal } from '../../shared/components/Modal'
import { QRArt } from '../../shared/components/QRCode'
import { AppShell, useToast, type ShellNavItem } from '../../shared/components/AppShell'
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

const NAV: ShellNavItem<CampusPage>[] = [
  { key: 'Dashboard', label: 'Dashboard', icon: Home }, { key: 'My QR', label: 'My QR', icon: QrCode }, { key: 'My Items', label: 'My Items', icon: PackageCheck },
  { key: 'Rewards', label: 'Rewards', icon: Gift }, { key: 'Leaderboard', label: 'Leaderboard', icon: Trophy }, { key: 'Guide', label: 'Guide', icon: BookOpen },
]
const FOOTER: ShellNavItem<CampusPage>[] = [{ key: 'Profile', label: 'Profile', icon: User }, { key: 'Notifications', label: 'Notifications', icon: Bell }]

export function CampusUserApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<CampusPage>('Dashboard')
  const [openItemId, setOpenItemId] = useState<string | null>(null)
  const [notificationMenu, setNotificationMenu] = useState(false)
  const [joinFlow, setJoinFlow] = useState(false)
  const [inQueue, setInQueue] = useState(false)
  const [leaveConfirm, setLeaveConfirm] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const { data, tier, unreadCount, markAllNotificationsRead, resetDemo, pending } = useAppState()
  const [resetOpen, setResetOpen] = useState(false)
  const { toast, notify, clear } = useToast()
  const navigate = (next: CampusPage) => { if (next !== 'My Items') setOpenItemId(null); setPage(next); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const openJoinFlow = () => { if (!inQueue) setJoinFlow(true) }
  const handleJoinComplete = () => { if (inQueue) return; setInQueue(true); notify('You’re in! We’ll let you know when it’s your turn at Booth A') }
  const startLeave = () => setLeaveConfirm(true)
  return <AppShell<CampusPage>
    shellClass="campus-shell" mainClass="campus-content"
    user={{ name: 'Michelle Lee', caption: <><i className={`tier-dot tier-dot--${tier.name.toLowerCase()}`} />{tier.name} tier</> }}
    navItems={NAV} footerItems={FOOTER} active={page} onNavigate={navigate} onSignOut={onSignOut}
    onProfileToggle={() => setNotificationMenu(false)}
    topbarActions={<div className="dropdown-wrap"><button className="icon-button bell-button" onClick={() => setNotificationMenu(!notificationMenu)}><Bell size={21} />{unreadCount > 0 && <i>{unreadCount}</i>}</button>{notificationMenu && <div className="dropdown notifications"><div className="dropdown-title"><strong>Notifications</strong><button onClick={() => markAllNotificationsRead()}>Mark all read</button></div>{data.notifications.slice(0, 3).map((n) => { const Icon = n.severity === 'warning' ? AlertTriangle : NOTIFICATION_ICONS[n.type]; return <div className={`notification ${n.read ? '' : 'unread'}`} key={n.id}><span className="notif-icon"><Icon size={16} /></span><p><strong>{n.title}</strong><small>{n.body}</small><time>{timeAgo(n.createdAt)}</time></p></div> })}<button className="dropdown-footer" onClick={() => { navigate('Notifications'); setNotificationMenu(false) }}>View all notifications</button></div>}</div>}
    profileMenu={(close) => <><button onClick={() => { navigate('Profile'); close() }}><User size={17} /> Profile</button><button onClick={() => { navigate('Rewards'); close() }}><Award size={17} /> {data.user.availablePoints.toLocaleString()} points</button><i /><button className="demo-reset" onClick={() => { close(); setResetOpen(true) }}><RotateCcw size={16} /> Reset demo data</button><button className="danger-text" onClick={onSignOut}><LogOut size={17} /> Sign out</button></>}
    bottomNav={{ keys: ['Dashboard', 'My Items', 'My QR', 'Rewards'], centerKey: 'My QR', more: true, moreKeys: ['Leaderboard', 'Guide', 'Profile'] }}
    toast={toast} onToastClose={clear}
    overlays={<>
      <JoinQueueFlow open={joinFlow} onClose={() => setJoinFlow(false)} onComplete={handleJoinComplete} />
      <Modal open={leaveConfirm} title="Leave this queue?" onClose={() => setLeaveConfirm(false)} actions={<><Button variant="secondary" onClick={() => setLeaveConfirm(false)}>Stay in queue</Button><Button variant="danger" onClick={() => { setInQueue(false); setLeaveConfirm(false) }}>Leave queue</Button></>}>
        <p className="confirm-copy">You’ll lose your current position and will need to scan the booth QR again to rejoin.</p>
      </Modal>
      <Modal open={resetOpen} title="Reset demo data?" onClose={() => { if (!pending) setResetOpen(false) }} actions={<><Button variant="secondary" disabled={pending} onClick={() => setResetOpen(false)}>Cancel</Button><Button loading={pending} disabled={pending} onClick={async () => { await resetDemo(); setResetOpen(false); notify('Demo data reset to the starting state') }}>Reset demo data</Button></>}>
        <p className="confirm-copy">Points, reward stock, redemptions, points history and notifications go back to their starting values. This only affects this browser.</p>
      </Modal>
      <Modal open={showQr} title="My QR" onClose={() => setShowQr(false)}>
        <div className="qr-popup">
          <div className="large-qr qr-popup-art" aria-label="Your APCycle account QR code"><QRArt /></div>
          <h3>Michelle Lee</h3><p>TP089491</p>
          <Button variant="ghost" size="sm" onClick={() => { setShowQr(false); navigate('My QR') }}>Go to My QR</Button>
        </div>
      </Modal>
    </>}>
    {page === 'Dashboard' && <CampusDashboard navigate={navigate} inQueue={inQueue} startJoin={openJoinFlow} startLeave={startLeave} showQr={() => setShowQr(true)} openItem={(id) => { setOpenItemId(id); navigate('My Items') }} />}
    {page === 'My QR' && <QueueScreen inQueue={inQueue} startJoin={openJoinFlow} startLeave={startLeave} />}
    {page === 'My Items' && <ItemsScreen key={openItemId ?? 'list'} initialItemId={openItemId} onClearInitial={() => setOpenItemId(null)} />}
    {page === 'Rewards' && <RewardsScreen notify={notify} onEarnMore={() => navigate('Guide')} />}
    {page === 'Leaderboard' && <LeaderboardScreen />}
    {page === 'Guide' && <GuideScreen />}
    {page === 'Profile' && <ProfileScreen notify={notify} />}
    {page === 'Notifications' && <NotificationsScreen />}
  </AppShell>
}
