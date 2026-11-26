import { useState } from 'react'
import {
  ArrowRightLeft,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Home,
  LogOut,
  Menu,
  PackageCheck,
  Settings,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react'
import { Logo } from '../../shared/components/Logo'
import { Avatar } from '../../shared/components/Avatar'
import { type CollectorPage, type ReceiveStep, LiveQueueBoard, IdentifyUser, type ReceiveRow, ReceivingForm, SubmissionSuccess, HandoverScreen, CollectorHistory } from './components'

export function CollectorApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<CollectorPage>('Live Queue')
  const [receiveStep, setReceiveStep] = useState<ReceiveStep>('identify')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [profileMenu, setProfileMenu] = useState(false)
  const [anonymous, setAnonymous] = useState(false)
  const [toast, setToast] = useState('')
  const [result, setResult] = useState<{ count: number; rows: ReceiveRow[] }>({ count: 4, rows: [] })
  const menu: { label: CollectorPage; icon: typeof Home }[] = [{ label: 'Live Queue', icon: Users }, { label: 'Receive Items', icon: PackageCheck }, { label: 'Handover', icon: ArrowRightLeft }, { label: 'History', icon: ClipboardList }]
  const navigate = (next: CollectorPage) => { setPage(next); setMobileMenu(false); if (next === 'Receive Items') setReceiveStep('identify'); window.scrollTo({ top: 0 }) }
  const startReceive = () => { setPage('Receive Items'); setReceiveStep('identify'); setAnonymous(false) }
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }
  return <div className="app-shell collector-shell">
    <aside className={`sidebar ${mobileMenu ? 'sidebar--mobile-open' : ''}`}><div className="sidebar-head"><Logo /><button className="icon-button mobile-close" onClick={() => setMobileMenu(false)}><X /></button></div><div className="sidebar-role"><Avatar name="Ahmad" small /><span><strong>Ahmad</strong><small>Collector · Booth A</small></span></div><nav className="side-nav">{menu.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => navigate(label)}><Icon /><span>{label}</span></button>)}</nav><div className="sidebar-bottom"><button><CircleHelp /><span>Collector guide</span></button><button onClick={onSignOut}><LogOut /><span>Sign out</span></button></div></aside>
    {mobileMenu && <button className="mobile-overlay" onClick={() => setMobileMenu(false)} />}
    <div className="app-main"><header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" onClick={() => setMobileMenu(true)}><Menu /></button><div><p>Booth A – Block E</p><h1>{page}</h1></div></div><div className="topbar-actions"><span className="booth-status"><span className="live-dot" /> Booth open</span><div className="dropdown-wrap"><button className="profile-button" onClick={() => setProfileMenu(!profileMenu)}><Avatar name="Ahmad" small /><span>Ahmad<small>Collector</small></span><ChevronDown /></button>{profileMenu && <div className="dropdown profile-menu"><button><User /><span>Collector profile</span></button><button><Settings /><span>Booth settings</span></button><i /><button className="danger-text" onClick={onSignOut}><LogOut /> Sign out</button></div>}</div></div></header>
      <main className="dashboard collector-content">
        {page === 'Live Queue' && <LiveQueueBoard onReceive={startReceive} notify={notify} />}
        {page === 'Receive Items' && receiveStep === 'identify' && <IdentifyUser notify={notify} onIdentified={(isAnonymous) => { setAnonymous(!!isAnonymous); setReceiveStep('form') }} />}
        {page === 'Receive Items' && receiveStep === 'form' && <ReceivingForm anonymous={anonymous} onBack={() => setReceiveStep('identify')} onSubmit={(count, rows) => { setResult({ count, rows }); setReceiveStep('success') }} />}
        {page === 'Receive Items' && receiveStep === 'success' && <SubmissionSuccess count={result.count} rows={result.rows} notify={notify} onNext={() => { setPage('Live Queue'); setReceiveStep('identify') }} />}
        {page === 'Handover' && <HandoverScreen notify={notify} />}
        {page === 'History' && <CollectorHistory />}
      </main>
      <nav className="bottom-nav">{menu.map(({ label, icon: Icon }) => <button key={label} className={page === label ? 'active' : ''} onClick={() => navigate(label)}><Icon /><span>{label}</span></button>)}</nav>
    </div>
    {toast && <div className="toast"><span><ShieldCheck />{toast}</span><button onClick={() => setToast('')}><X /></button></div>}
  </div>
}
