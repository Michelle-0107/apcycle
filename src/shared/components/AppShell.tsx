import { useState, type ReactNode } from 'react'
import { ChevronDown, Leaf, LogOut, Menu, PanelLeftClose, PanelLeftOpen, ShieldCheck, X, type LucideIcon } from 'lucide-react'
import { Logo } from './Logo'
import { Avatar } from './Avatar'

export interface ShellNavItem<K extends string> { key: K; label: string; icon: LucideIcon }

export interface AppShellProps<K extends string> {
  /** Extra class on the root, e.g. "campus-shell". Every shell also gets "unified-shell". */
  shellClass: string
  user: { name: string; caption: ReactNode }
  navItems: ShellNavItem<K>[]
  /** Sidebar footer links (Profile, guides…). Sign out is always appended last by the shell. */
  footerItems?: (ShellNavItem<K> & { onClick?: () => void; navigable?: boolean })[]
  active: K
  onNavigate: (key: K) => void
  onSignOut: () => void
  /** Topbar right-hand items placed before the profile button (bell, status chips…). */
  topbarActions?: ReactNode
  /** Contents of the profile dropdown. Receives a close() callback. */
  profileMenu: (close: () => void) => ReactNode
  /** Called when the profile button is toggled (lets the role close its own dropdowns). */
  onProfileToggle?: () => void
  /** Mobile bottom navigation. centerKey renders as the raised QR-style pill; moreKeys highlight "More". */
  bottomNav?: { keys: K[]; centerKey?: K; more?: boolean; moreKeys?: K[] }
  mainClass: string
  toast?: string
  onToastClose?: () => void
  /** Modals and other overlays rendered at the root. */
  overlays?: ReactNode
  children: ReactNode
}

export function AppShell<K extends string>(p: AppShellProps<K>) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const go = (k: K) => { setMobileMenu(false); p.onNavigate(k) }
  const all = [...p.navItems, ...(p.footerItems ?? [])]
  const iconFor = (k: K) => all.find((i) => i.key === k)!.icon
  const labelFor = (k: K) => all.find((i) => i.key === k)!.label
  return <div className={`app-shell unified-shell ${p.shellClass}`}>
    <aside className={`sidebar overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pt-[18px] pb-3 ${collapsed ? 'sidebar--collapsed' : ''} ${mobileMenu ? 'sidebar--mobile-open' : ''}`}>
      <div className="sidebar-head pb-4">{collapsed
        ? <button className="logo-expand" aria-label="Expand sidebar" onClick={() => setCollapsed(false)}><span className="logo-mark"><Leaf size={20} fill="currentColor" className="logo-expand-leaf" /><PanelLeftOpen size={18} className="logo-expand-icon" /></span></button>
        : <><Logo /><button className="sidebar-toggle" aria-label="Collapse sidebar" onClick={() => setCollapsed(true)}><PanelLeftClose size={18} /></button></>}<button className="icon-button mobile-close" onClick={() => setMobileMenu(false)}><X /></button></div>
      <div className="sidebar-role mb-[14px] [@media(max-height:760px)]:py-2 [@media(max-height:760px)]:px-[10px] [@media(max-height:760px)]:mb-[10px]"><Avatar name={p.user.name} small />{!collapsed && <span><strong>{p.user.name}</strong><small>{p.user.caption}</small></span>}</div>
      <nav className="side-nav">{p.navItems.map(({ key, label, icon: Icon }) => <button key={key} className={p.active === key ? 'active' : ''} onClick={() => go(key)}><Icon size={20} /><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom pt-2 mt-[6px]">{(p.footerItems ?? []).map(({ key, label, icon: Icon, onClick, navigable = true }) => <button key={key} className={navigable && p.active === key ? 'active' : ''} onClick={() => { if (onClick) onClick(); else if (navigable) go(key) }}><Icon size={20} /><span>{label}</span></button>)}<button className="signout" onClick={p.onSignOut}><LogOut size={20} /><span>Sign out</span></button></div>
    </aside>
    {mobileMenu && <button className="mobile-overlay" onClick={() => setMobileMenu(false)} />}
    <div className="app-main">
      <header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" onClick={() => setMobileMenu(true)}><Menu /></button><span className="topbar-logo hidden max-[767px]:flex"><Logo /></span><div><p>APCycle</p><h1>{labelFor(p.active)}</h1></div></div>
        <div className="topbar-actions">
          {p.topbarActions}
          <div className="dropdown-wrap"><button className="profile-button" onClick={() => { setProfileOpen(!profileOpen); p.onProfileToggle?.() }}><Avatar name={p.user.name} small /><span className="justify-center">{p.user.name}</span><ChevronDown size={16} /></button>{profileOpen && <div className="dropdown profile-menu w-[210px]">{p.profileMenu(() => setProfileOpen(false))}</div>}</div>
        </div>
      </header>
      <main className={`dashboard ${p.mainClass}`}>{p.children}</main>
      {p.bottomNav && <nav className="bottom-nav">{p.bottomNav.keys.map((k) => { const Icon = iconFor(k); const center = k === p.bottomNav!.centerKey; return <button key={k} className={`${p.active === k ? 'active' : ''} ${center ? 'bottom-nav-qr' : ''}`} onClick={() => go(k)}>{center ? <i className="qr-fab"><Icon size={24} /></i> : <Icon size={21} />}<span>{labelFor(k)}</span></button> })}{p.bottomNav.more && <button className={(p.bottomNav.moreKeys ?? []).includes(p.active) ? 'active' : ''} onClick={() => setMobileMenu(true)}><Menu size={21} /><span>More</span></button>}</nav>}
    </div>
    {p.overlays}
    {p.toast && <div className="toast"><span><ShieldCheck size={18} />{p.toast}</span><button onClick={p.onToastClose}><X size={16} /></button></div>}
  </div>
}

/** Close-on-select helper for profile menu rows. */
export function useToast() {
  const [toast, setToast] = useState('')
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }
  return { toast, notify, clear: () => setToast('') }
}
