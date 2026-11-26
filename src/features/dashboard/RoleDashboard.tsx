import { useState } from 'react'
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Leaf,
  LogOut,
  Menu,
  PackageCheck,
  QrCode,
  Recycle,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
  X,
} from 'lucide-react'
import type { Role } from '../../types/index'
import { roleDetails } from '../../shared/config/roleDetails'
import { Logo } from '../../shared/components/Logo'
import { Button } from '../../shared/components/Button'
import { Card } from '../../shared/components/Card'
import { StatusBadge } from '../../shared/components/StatusBadge'
import { Avatar } from '../../shared/components/Avatar'
import { Modal } from '../../shared/components/Modal'
import { QRDisplay } from '../../shared/components/QRCode'
import { ProgressBar } from '../../shared/components/ProgressBar'
import { StatCard } from '../../shared/components/StatCard'

export function Dashboard({
  role,
  onSignOut,
}: {
  role: Role
  onSignOut: () => void
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [profile, setProfile] = useState(false)
  const [notifications, setNotifications] = useState(false)
  const [idle, setIdle] = useState(false)
  const [scanner, setScanner] = useState(false)
  const [toast, setToast] = useState('Welcome back, Aisyah')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const menu = roleDetails[role].menu
  const items = [
    { id: 'APC-10832', item: 'Dell Inspiron 14', type: 'Laptop', date: '24 Jun 2025', status: 'Under Assessment' },
    { id: 'APC-10791', item: 'Samsung Galaxy S20', type: 'Mobile phone', date: '18 Jun 2025', status: 'Repairable' },
    { id: 'APC-10644', item: 'Logitech Keyboard', type: 'Accessory', date: '02 Jun 2025', status: 'Recycled' },
  ].filter((item) => item.item.toLowerCase().includes(search.toLowerCase()) || item.id.toLowerCase().includes(search.toLowerCase()))
  return (
    <div className="app-shell">
      <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''} ${mobileMenu ? 'sidebar--mobile-open' : ''}`}>
        <div className="sidebar-head"><Logo compact={collapsed} /><button className="icon-button mobile-close" onClick={() => setMobileMenu(false)}><X /></button></div>
        <div className="sidebar-role">
          <Avatar small />
          {!collapsed && <span><strong>Aisyah Rahman</strong><small>{roleDetails[role].caption}</small></span>}
        </div>
        <nav className="side-nav">
          
          {menu.map(({ label, icon: Icon }, index) => <button key={label} className={index === 0 ? 'active' : ''} onClick={() => index ? setToast(`${label} screen is ready for the next build phase`) : undefined}><Icon size={20} /><span>{label}</span></button>)}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={() => setIdle(true)}><CircleHelp size={20} /><span>Session controls</span></button>
          <button><Settings size={20} /><span>Preferences</span></button>
          <button className="collapse" onClick={() => setCollapsed(!collapsed)}><ChevronLeft size={19} /><span>Collapse sidebar</span></button>
        </div>
      </aside>
      {mobileMenu && <button className="mobile-overlay" onClick={() => setMobileMenu(false)} aria-label="Close menu" />}
      <div className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            <button className="icon-button menu-button" onClick={() => setMobileMenu(true)}><Menu size={21} /></button>
            <div><p>APCycle</p><h1>Overview</h1></div>
          </div>
          <div className="topbar-actions">
            <div className="dropdown-wrap">
              <button className="icon-button bell-button" onClick={() => { setNotifications(!notifications); setProfile(false) }}><Bell size={21} /><i>3</i></button>
              {notifications && <div className="dropdown notifications">
                <div className="dropdown-title"><strong>Notifications</strong><button>Mark all read</button></div>
                <div className="notification unread"><span className="notif-icon"><Wrench size={16} /></span><p><strong>Assessment complete</strong><small>Your Dell Inspiron 14 is repairable.</small><time>12 min ago</time></p></div>
                <div className="notification unread"><span className="notif-icon blue"><PackageCheck size={16} /></span><p><strong>Item handed over</strong><small>Collector Farid received APC-10832.</small><time>Yesterday</time></p></div>
                <button className="dropdown-footer">View all notifications</button>
              </div>}
            </div>
            <div className="dropdown-wrap">
              <button className="profile-button" onClick={() => { setProfile(!profile); setNotifications(false) }}><Avatar small /><span>Aisyah Rahman<small>{role}</small></span><ChevronDown size={16} /></button>
              {profile && <div className="dropdown profile-menu">
                <button><User size={17} /> Profile</button>
                <button onClick={() => setIdle(true)}><CircleHelp size={17} /> Show idle warning</button>
                <i />
                <button className="danger-text" onClick={onSignOut}><LogOut size={17} /> Sign out</button>
              </div>}
            </div>
          </div>
        </header>
        <main className="dashboard">
          <div className="welcome-row">
            <div><p className="eyebrow">Tuesday, 24 June</p><h2>Good morning, Aisyah</h2><span>Here’s how your recycling journey is looking today.</span></div>
            <Button icon={<QrCode size={18} />} onClick={() => setScanner(true)}>{role === 'Campus User' ? 'Register an item' : 'Scan item QR'}</Button>
          </div>
          <div className="stats-grid">
            <StatCard icon={<PackageCheck />} value="12" label="Items registered" trend="+3 this month" tone="green" />
            <StatCard icon={<Recycle />} value="8" label="Items recovered" trend="67% recovery rate" tone="teal" />
            <StatCard icon={<Wrench />} value="2" label="In progress" trend="Last updated today" tone="amber" />
            <StatCard icon={<Leaf />} value="18.4 kg" label="Waste diverted" trend="+4.2 kg this month" tone="blue" />
          </div>
          <div className="dashboard-grid">
            <Card className="activity-card">
              <div className="card-title-row"><div><h3>Recent items</h3><p>Track your latest e-waste registrations</p></div><Button variant="ghost" size="sm">View all <ChevronRight size={16} /></Button></div>
              <div className="table-toolbar">
                <label className="search-box"><Search size={17} /><input placeholder="Search items..." value={search} onChange={(e) => setSearch(e.target.value)} /></label>
                <select aria-label="Filter by status"><option>All statuses</option><option>Under Assessment</option><option>Recycled</option></select>
              </div>
              <div className="table-wrap">
                <table><thead><tr><th>Item</th><th>Type</th><th>Registered</th><th>Status</th><th /></tr></thead>
                  <tbody>{items.map((item) => <tr key={item.id}><td><strong>{item.item}</strong><small>{item.id}</small></td><td>{item.type}</td><td>{item.date}</td><td><StatusBadge>{item.status}</StatusBadge></td><td><button className="icon-button"><ChevronRight size={17} /></button></td></tr>)}</tbody>
                </table>
                {!items.length && <div className="empty-state"><Search size={28} /><strong>No items found</strong><span>Try another search term.</span></div>}
              </div>
              <div className="pagination"><span>Showing {items.length} of 12 items</span><div><button disabled={page === 1} onClick={() => setPage(1)}><ChevronLeft size={16} /></button><button className="active">1</button><button onClick={() => setPage(2)}>2</button><button onClick={() => setPage(3)}>3</button><button onClick={() => setPage(Math.min(3, page + 1))}><ChevronRight size={16} /></button></div></div>
            </Card>
            <div className="side-cards">
              <Card className="impact-card">
                <div className="card-title-row"><div><h3>Your impact</h3><p>Look how much you’ve helped so far</p></div><span className="impact-leaf"><Leaf /></span></div>
                <div className="impact-ring"><strong>Top 15%</strong><span>of campus recyclers</span></div>
                <div className="impact-progress"><span><b>Monthly goal</b><small>4 of 5 items</small></span><ProgressBar value={80} /></div>
              </Card>
              <Card className="tip-card"><span><Sparkles size={18} /> Eco tip</span><p>Remove batteries from devices before drop-off when it’s safe to do so.</p><button>Learn more <ChevronRight size={15} /></button></Card>
            </div>
          </div>
        </main>
        <nav className="bottom-nav">
          {menu.slice(0, 4).map(({ label, icon: Icon }, i) => <button className={i === 0 ? 'active' : ''} key={label}><Icon size={21} /><span>{label}</span></button>)}
          <button onClick={() => setProfile(true)}><User size={21} /><span>Profile</span></button>
        </nav>
      </div>
      <Modal open={idle} title="Your session is about to expire" onClose={() => setIdle(false)} actions={<><Button variant="secondary" onClick={onSignOut}>Sign out</Button><Button onClick={() => { setIdle(false); setToast('You’re signed in for another 30 minutes') }}>Stay signed in</Button></>}>
        <div className="idle-content"><span className="warning-icon"><ShieldCheck size={26} /></span><div><p>You will be signed out in <strong>2:00</strong> due to inactivity.</p><small>This helps keep your account and personal data secure.</small></div></div>
      </Modal>
      <Modal open={scanner} title={role === 'Campus User' ? 'Your personal QR code' : 'Scan item QR code'} onClose={() => setScanner(false)}>
        {role === 'Campus User' ? <QRDisplay /> : <div className="scanner"><div className="scanner-view"><ScanLine size={48} /><i /><span>Position the QR code inside the frame</span></div><Button full onClick={() => { setScanner(false); setToast('Item APC-10832 scanned successfully') }}>Simulate scan</Button><button className="link-button">Enter code manually</button></div>}
      </Modal>
      {toast && <div className="toast"><span><ShieldCheck size={18} />{toast}</span><button onClick={() => setToast('')}><X size={16} /></button></div>}
    </div>
  )
}
