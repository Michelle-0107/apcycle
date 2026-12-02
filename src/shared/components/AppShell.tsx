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
  const isCampus = p.shellClass === 'campus-shell'
  const topbarTitleShowCls =
    p.shellClass === 'campus-shell'
      ? 'hidden min-[768px]:flex'
      : p.shellClass === 'collector-shell'
        ? 'hidden min-[1021px]:flex'
        : p.shellClass === 'technician-shell'
          ? 'hidden min-[901px]:flex'
          : 'hidden min-[1051px]:flex'
  const navBtnBase =
    'w-full h-11 px-3 border-0 bg-transparent flex items-center gap-[13px] mb-[3px] relative whitespace-nowrap overflow-hidden rounded-[var(--r-control)] text-[15px] font-medium text-[#BAC6D8] hover:bg-[rgba(148,163,184,0.1)] hover:text-[#F1F5F9] [&_svg]:w-5 [&_svg]:h-5 [&_svg]:flex-none'
  const navBtnActive = '!bg-[#203C6A] !text-[#fff] font-semibold [&_svg]:!text-[#E5EFFB]'
  const navBtnCollapsed = collapsed
    ? isCampus
      ? 'min-[1024px]:justify-center min-[1024px]:px-0 min-[1024px]:[&_span]:hidden'
      : 'min-[1001px]:justify-center min-[1001px]:px-0 min-[1001px]:[&_span]:hidden'
    : ''

  return <div className={`app-shell unified-shell min-h-screen flex bg-[var(--background)] ${p.shellClass}`}>
    <aside
      className={`sidebar fixed inset-y-0 left-0 z-30 flex flex-col bg-[#111C33] text-[#fff] border-r-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pt-[18px] pb-3 transition-[transform,margin-left,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] [&_.logo]:text-[#fff] [&_.logo>span:last-child_span]:text-[#fff] [&_.logo-mark]:!bg-[linear-gradient(145deg,#2563EB,#0EA5E9)] [&_.logo-mark]:!text-[#fff] ${
        isCampus
          ? `${collapsed ? 'min-[1024px]:w-[76px] min-[1024px]:px-3' : 'min-[1024px]:w-[256px] min-[1024px]:px-4'} max-[1023px]:w-[260px] max-[1023px]:px-[15px] max-[1023px]:shadow-[12px_0_30px_rgba(0,0,0,0.12)] ${mobileMenu ? 'sidebar--mobile-open translate-x-0' : 'max-[1023px]:-translate-x-full'}`
          : `${collapsed ? 'min-[1001px]:w-[76px] min-[1001px]:px-3' : 'min-[1001px]:w-[256px] min-[1001px]:px-4'} max-[1000px]:w-[260px] max-[1000px]:px-[15px] max-[1000px]:shadow-[12px_0_30px_rgba(0,0,0,0.12)] ${mobileMenu ? 'sidebar--mobile-open translate-x-0' : 'max-[1000px]:-translate-x-full'}`
      } ${collapsed ? 'sidebar--collapsed' : ''}`}
    >
      <div className={`sidebar-head flex items-center justify-between gap-2 pt-[2px] px-[6px] pb-4 ${collapsed ? 'justify-center gap-0' : ''}`}>
        {collapsed
          ? <button className="logo-expand block mx-auto p-0 border-0 bg-transparent cursor-pointer rounded-[10px] focus-visible:outline-2 focus-visible:outline-[#60A5FA] focus-visible:outline-offset-2 group" aria-label="Expand sidebar" onClick={() => setCollapsed(false)}>
              <span className="logo-mark w-9 h-9 grid place-items-center rounded-[var(--r-control)] text-[#fff] bg-[linear-gradient(145deg,#2563EB,#0EA5E9)]">
                <Leaf size={20} fill="currentColor" className="logo-expand-leaf col-start-1 row-start-1 transition-[opacity,transform] duration-150 group-hover:opacity-0 group-hover:scale-[0.8]" />
                <PanelLeftOpen size={18} className="logo-expand-icon col-start-1 row-start-1 opacity-0 scale-[0.8] transition-[opacity,transform] duration-150 group-hover:opacity-100 group-hover:scale-100" />
              </span>
            </button>
          : <>
              <Logo />
              <button
                className={`sidebar-toggle w-7 h-7 flex-[0_0_28px] grid place-items-center border-0 rounded-[7px] bg-transparent text-[#94A3B8] cursor-pointer hover:bg-[#1E293B] hover:text-[#F1F5F9] ${isCampus ? 'max-[1023px]:hidden' : 'max-[1000px]:hidden'}`}
                aria-label="Collapse sidebar"
                onClick={() => setCollapsed(true)}
              >
                <PanelLeftClose size={18} />
              </button>
            </>}
        <button className={`icon-button mobile-close hidden ${isCampus ? 'max-[1023px]:grid' : 'max-[1000px]:grid'}`} onClick={() => setMobileMenu(false)}><X /></button>
      </div>
      <div className={`sidebar-role flex items-center gap-[11px] m-0 mb-[14px] py-[10px] px-3 bg-[#19253D] border border-[rgba(148,163,184,0.16)] rounded-[12px] min-w-0 overflow-hidden [&_.avatar]:!bg-[rgba(59,130,246,0.25)] [&_.avatar]:!text-[#DBEAFE] [&>span]:flex [&>span]:flex-col [&>span]:whitespace-nowrap [&>span]:min-w-0 [&>span]:leading-[1.25] [&_strong]:text-[#fff] [&_strong]:text-[15px] [&_strong]:overflow-hidden [&_strong]:text-ellipsis [&_small]:text-[rgba(255,255,255,0.65)] [&_small]:text-[13px] [&_small]:mt-[2px] [&_small]:overflow-hidden [&_small]:text-ellipsis [@media(max-height:760px)]:py-2 [@media(max-height:760px)]:px-[10px] [@media(max-height:760px)]:mb-[10px] ${collapsed ? 'min-[1001px]:border-0 min-[1001px]:p-[7px] min-[1001px]:justify-center' : ''}`}>
        <Avatar name={p.user.name} small />
        {!collapsed && <span><strong>{p.user.name}</strong><small>{p.user.caption}</small></span>}
      </div>
      <nav className="side-nav flex-1">
        {p.navItems.map(({ key, label, icon: Icon }) => (
          <button key={key} className={`${navBtnBase} ${navBtnCollapsed} ${p.active === key ? `active ${navBtnActive}` : ''}`} onClick={() => go(key)}>
            <Icon size={20} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom border-t border-[rgba(148,163,184,0.14)] pt-2 mt-[6px]">
        {(p.footerItems ?? []).map(({ key, label, icon: Icon, onClick, navigable = true }) => (
          <button key={key} className={`${navBtnBase} ${navBtnCollapsed} ${navigable && p.active === key ? `active ${navBtnActive}` : ''}`} onClick={() => { if (onClick) onClick(); else if (navigable) go(key) }}>
            <Icon size={20} /><span>{label}</span>
          </button>
        ))}
        <button className={`signout ${navBtnBase} ${navBtnCollapsed} hover:!text-[#FCA5A5] hover:!bg-[rgba(239,68,68,0.1)]`} onClick={p.onSignOut}>
          <LogOut size={20} /><span>Sign out</span>
        </button>
      </div>
    </aside>
    {mobileMenu && <button className={`mobile-overlay hidden ${isCampus ? 'max-[1023px]:block' : 'max-[1000px]:block'} fixed z-[29] inset-0 border-0 bg-[rgba(17,24,39,0.42)]`} onClick={() => setMobileMenu(false)} />}
    <div className={`app-main min-w-0 transition-[transform,margin-left,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
      isCampus
        ? `${collapsed ? 'min-[1024px]:ml-[76px] min-[1024px]:w-[calc(100%-76px)]' : 'min-[1024px]:ml-[256px] min-[1024px]:w-[calc(100%-256px)]'} max-[1023px]:ml-0 max-[1023px]:w-full`
        : `${collapsed ? 'min-[1001px]:ml-[76px] min-[1001px]:w-[calc(100%-76px)]' : 'min-[1001px]:ml-[256px] min-[1001px]:w-[calc(100%-256px)]'} max-[1000px]:ml-0 max-[1000px]:w-full`
    }`}>
      <header className="topbar sticky top-0 z-20 flex items-center justify-between w-full h-[56px] px-6 sm:px-8 max-[767px]:px-4 bg-[rgba(255,255,255,0.88)] max-[1000px]:bg-[#fff] backdrop-blur-[16px] border-b border-[rgba(226,232,240,0.8)]">
        <div className="topbar-title flex items-center gap-[10px]">
          <button className={`icon-button menu-button hidden ${isCampus ? 'max-[1023px]:grid' : 'max-[1000px]:grid'} max-[767px]:hidden`} onClick={() => setMobileMenu(true)}><Menu /></button>
          <span className="topbar-logo hidden max-[767px]:flex [&_.logo]:text-[18px] [&_.logo]:gap-2 [&_.logo-mark]:w-[30px] [&_.logo-mark]:h-[30px] [&_.logo-mark_svg]:w-4 [&_.logo-mark_svg]:h-4"><Logo /></span>
          <div className={`${topbarTitleShowCls} flex-col justify-center`}>
            <p className="hidden">APCycle</p>
            <h1 className="text-[20px] font-bold text-[#0F172A] m-0 leading-[1.3] tracking-[-0.02em]">{labelFor(p.active)}</h1>
          </div>
        </div>
        <div className="topbar-actions flex items-center gap-[10px] max-[767px]:gap-1">
          {p.topbarActions}
          <div className="dropdown-wrap relative">
            <button
              className="profile-button border-0 bg-transparent flex items-center h-12 max-[767px]:h-10 py-0 pr-2 pl-1 max-[767px]:px-[2px] gap-[10px] rounded-[10px] text-[var(--text)] hover:bg-[#F1F5F9] [&_.avatar]:shadow-[0_0_0_2px_#fff,0_0_0_3.5px_#CBD5E1] max-[1000px]:[&_.avatar]:w-8 max-[1000px]:[&_.avatar]:h-8 max-[1000px]:[&_.avatar]:text-[12px] max-[1000px]:[&_.avatar]:!bg-[#DBEAFE] max-[1000px]:[&_.avatar]:!text-[#1D4ED8] max-[1000px]:[&_.avatar]:shadow-none"
              onClick={() => { setProfileOpen(!profileOpen); p.onProfileToggle?.() }}
            >
              <Avatar name={p.user.name} small />
              <span className="justify-center leading-[1.25] text-[14px] font-medium text-[#1E293B] max-[767px]:hidden">{p.user.name}</span>
              <ChevronDown size={16} className="text-[#64748B] max-[767px]:hidden" />
            </button>
            {profileOpen && <div className="dropdown profile-menu w-[210px] max-[767px]:fixed max-[767px]:top-[62px] max-[767px]:right-3 max-[767px]:left-auto">{p.profileMenu(() => setProfileOpen(false))}</div>}
          </div>
        </div>
      </header>
      <main className={`dashboard ${
        isCampus
          ? 'max-w-[1120px] mx-auto px-6 sm:px-8 min-[1024px]:px-10 pt-8 pb-[56px] max-[1023px]:pb-[96px] max-[767px]:pt-[18px] max-[767px]:px-4 max-[767px]:pb-[calc(84px+env(safe-area-inset-bottom))]'
          : 'max-w-[1440px] mx-auto pt-8 px-9 pb-[56px] max-[1000px]:pb-[96px] max-[767px]:pt-5 max-[767px]:px-4 max-[767px]:pb-[90px]'
      } ${p.mainClass}`}>{p.children}</main>
      {p.bottomNav && (
        <nav className={`bottom-nav hidden ${isCampus ? 'max-[1023px]:flex' : 'max-[1000px]:flex'} fixed z-25 bottom-0 left-0 right-0 w-full h-auto bg-[#fff] border-t border-[rgba(226,232,240,0.8)] shadow-[0_-4px_12px_rgba(15,23,42,0.06),0_-1px_0_rgba(226,232,240,0.8)] justify-around items-end overflow-visible pt-2 px-1 pb-[calc(8px+env(safe-area-inset-bottom))]`}>
          {p.bottomNav.keys.map((k) => {
            const Icon = iconFor(k)
            const center = k === p.bottomNav!.centerKey
            const isActive = p.active === k
            return (
              <button
                key={k}
                className={`flex-1 max-w-[120px] h-[50px] border-0 bg-transparent flex flex-col items-center justify-end gap-1 p-0 text-[12px] rounded-[10px] [&_span]:leading-[14px] [&_span]:text-[12px] ${
                  isActive ? 'active text-[#2563EB] font-bold' : 'font-medium text-[var(--muted)]'
                } ${
                  center
                    ? 'bottom-nav-qr relative justify-end overflow-visible bg-transparent pb-0 [&_span]:relative [&_span]:z-[1]'
                    : '[&_svg]:w-[46px] [&_svg]:h-[28px] [&_svg]:py-[3px] [&_svg]:px-3 [&_svg]:box-border [&_svg]:rounded-full'
                } ${isActive && !center ? '[&_svg]:bg-[#EFF6FF]' : ''}`}
                onClick={() => go(k)}
              >
                {center ? (
                  <i className={`qr-fab grid place-items-center w-[42px] h-[42px] max-[767px]:w-9 max-[767px]:h-[30px] rounded-full text-[#fff] p-[2.5px] shadow-[0_3px_10px_rgba(37,99,235,0.35)] mb-1 [&_svg]:w-[22px] [&_svg]:h-[22px] max-[767px]:[&_svg]:w-5 max-[767px]:[&_svg]:h-5 [&_svg]:text-[#fff] ${isActive ? 'bg-[#1D4ED8]' : 'bg-[#2563EB]'}`}>
                    <Icon size={24} />
                  </i>
                ) : (
                  <Icon size={21} />
                )}
                <span>{labelFor(k)}</span>
              </button>
            )
          })}
          {p.bottomNav.more && (
            <button
              className={`flex-1 max-w-[120px] h-[50px] border-0 bg-transparent flex flex-col items-center justify-end gap-1 p-0 text-[12px] rounded-[10px] [&_span]:leading-[14px] [&_span]:text-[12px] [&_svg]:w-[46px] [&_svg]:h-[28px] [&_svg]:py-[3px] [&_svg]:px-3 [&_svg]:box-border [&_svg]:rounded-full ${
                (p.bottomNav.moreKeys ?? []).includes(p.active) ? 'active text-[#2563EB] font-bold [&_svg]:bg-[#EFF6FF]' : 'font-medium text-[var(--muted)]'
              }`}
              onClick={() => setMobileMenu(true)}
            >
              <Menu size={21} /><span>More</span>
            </button>
          )}
        </nav>
      )}
    </div>
    {p.overlays}
    {p.toast && <div className="toast fixed z-[150] right-[25px] bottom-6 min-w-[240px] min-h-[46px] pl-[14px] pr-[10px] rounded-[9px] bg-[#0F172A] shadow-[var(--shadow-lg)] text-[#fff] flex justify-between items-center animate-[toast-in_.25s_ease] max-[767px]:bottom-[78px] max-[767px]:left-4 max-[767px]:right-4 [&>span]:flex [&>span]:items-center [&>span]:gap-[9px] [&>span]:text-[14px] [&>button]:border-0 [&>button]:bg-transparent [&>button]:text-[#fff] [&>button]:w-[30px] [&>button]:h-[30px] [&>button]:grid [&>button]:place-items-center"><span><ShieldCheck size={18} />{p.toast}</span><button onClick={p.onToastClose}><X size={16} /></button></div>}
  </div>
}

/** Close-on-select helper for profile menu rows. */
export function useToast() {
  const [toast, setToast] = useState('')
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }
  return { toast, notify, clear: () => setToast('') }
}
