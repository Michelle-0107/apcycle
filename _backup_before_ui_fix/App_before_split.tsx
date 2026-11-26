import { useMemo, useState, type ReactNode } from 'react'
import { AppProvider, useAppState } from './state/AppContext'
import { ApiError } from './services/mockApi'
import type { NotificationType, Redemption, RewardIconKey } from './data/types'
import { formatDate, formatPoints, timeAgo } from './lib/format'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  AlertOctagon,
  BarChart3,
  Award,
  ArrowRightLeft,
  Bell,
  BookOpen,
  Box,
  Building2,
  Cable,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDollarSign,
  CircleHelp,
  ClipboardList,
  Clock,
  Coins,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FileDown,
  FileSpreadsheet,
  Gift,
  Home,
  Laptop,
  Layers,
  Leaf,
  Lightbulb,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Medal,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Minus,
  MonitorSmartphone,
  MousePointer2,
  PackageCheck,
  Plus,
  Printer,
  QrCode,
  Recycle,
  RotateCcw,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  SkipForward,
  Smartphone,
  Sparkles,
  Tablet,
  ToggleRight,
  TreePine,
  Trophy,
  User,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  Wrench,
  Weight,
  Upload,
  Trash2,
  X,
  Zap,
  ArrowUpRight,
  Hourglass,
} from 'lucide-react'

type Role = 'Campus User' | 'Collector' | 'Technician' | 'Admin'
type AuthView = 'login' | 'register' | 'register-success' | 'forgot' | 'inbox' | 'reset' | 'reset-success'

const roleDetails: Record<Role, { caption: string; icon: typeof User; menu: { label: string; icon: typeof Home }[] }> = {
  'Campus User': {
    caption: 'Student / Staff',
    icon: User,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'My items', icon: PackageCheck },
      { label: 'Register item', icon: QrCode },
      { label: 'Drop-off points', icon: Recycle },
    ],
  },
  Collector: {
    caption: 'Collection team',
    icon: Recycle,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'Scan handover', icon: ScanLine },
      { label: 'Collections', icon: PackageCheck },
      { label: 'Batches', icon: FileText },
    ],
  },
  Technician: {
    caption: 'Assessment team',
    icon: Wrench,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'Assessments', icon: ShieldCheck },
      { label: 'Repairs', icon: Wrench },
      { label: 'Scan item', icon: ScanLine },
    ],
  },
  Admin: {
    caption: 'System administrator',
    icon: ShieldCheck,
    menu: [
      { label: 'Overview', icon: Home },
      { label: 'Users', icon: Users },
      { label: 'All items', icon: PackageCheck },
      { label: 'Reports', icon: FileText },
      { label: 'Settings', icon: Settings },
    ],
  },
}

function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <div className={`logo ${light ? 'logo--light' : ''}`}>
      <span className="logo-mark"><Leaf size={20} fill="currentColor" /></span>
      {!compact && <span>AP<span>Cycle</span></span>}
    </div>
  )
}

function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading,
  full,
  icon,
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  full?: boolean
  icon?: ReactNode
}) {
  return (
    <button className={`button button--${variant} button--${size} ${full ? 'button--full' : ''} ${className}`} {...props}>
      {loading ? <span className="spinner" /> : icon}
      {children}
    </button>
  )
}

function Field({
  label,
  error,
  hint,
  icon,
  action,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  hint?: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className={`input-wrap ${error ? 'input-wrap--error' : ''}`}>
        {icon && <span className="input-icon">{icon}</span>}
        <input className="input" {...props} />
        {action && <span className="input-action">{action}</span>}
      </span>
      {error && <span className="field-error">{error}</span>}
      {!error && hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

function Checkbox({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: () => void }) {
  return (
    <label className="checkbox">
      <input type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  )
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

function StatusBadge({ children }: { children: string }) {
  const key = children.toLowerCase().replaceAll(' ', '-')
  return <span className={`status status--${key}`}>{children}</span>
}

const AVATAR_TONES = ['sage', 'apricot', 'sky', 'peach', 'lavender'] as const

function Avatar({ name = 'Aisyah Rahman', small = false }: { name?: string; small?: boolean }) {
  const initials = name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  // Same name always gets the same colour.
  const hash = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
  const tone = name === 'Michelle Lee' ? 'ice' : AVATAR_TONES[hash % AVATAR_TONES.length]
  return <span className={`avatar avatar--${tone} ${small ? 'avatar--small' : ''}`}>{initials}</span>
}

function Modal({
  open,
  title,
  children,
  onClose,
  actions,
}: {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
  actions?: ReactNode
}) {
  if (!open) return null
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  )
}

function QRArt({ value = 'APCYCLE:TP089491' }: { value?: string }) {
  // Looks like a real 25×25 (version 2) QR: finder eyes, separators, timing lines,
  // alignment pattern and quiet zone. Data modules are a stable hash of `value`.
  const N = 25
  const modules = useMemo(() => {
    let seed = 2166136261
    for (const ch of value) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619)
    const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) % 1000) / 1000 }
    const grid: boolean[][] = Array.from({ length: N }, () => Array.from({ length: N }, () => rand() < 0.48))
    const reserved: boolean[][] = Array.from({ length: N }, () => Array(N).fill(false))
    const finder = (ox: number, oy: number) => {
      for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
        const gx = ox + x, gy = oy + y
        if (gx < 0 || gy < 0 || gx >= N || gy >= N) continue
        const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3))
        grid[gy][gx] = x >= 0 && x <= 6 && y >= 0 && y <= 6 && ring !== 2
        reserved[gy][gx] = true
      }
    }
    finder(0, 0); finder(N - 7, 0); finder(0, N - 7)
    for (let k = 8; k < N - 8; k++) { grid[6][k] = k % 2 === 0; grid[k][6] = k % 2 === 0; reserved[6][k] = reserved[k][6] = true }
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const ring = Math.max(Math.abs(x), Math.abs(y))
      grid[18 + y][18 + x] = ring !== 1
    }
    grid[N - 8][8] = true
    return grid
  }, [value])
  const quiet = 2
  const size = N + quiet * 2
  let d = ''
  modules.forEach((row, y) => row.forEach((on, x) => { if (on) d += `M${x + quiet} ${y + quiet}h1v1h-1z` }))
  return <svg className="qr-art" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="QR code">
    <rect width={size} height={size} fill="#fff" />
    <path d={d} fill="#0F172A" />
  </svg>
}

function QRDisplay({ code = 'APC-TP089491-24' }: { code?: string }) {
  const [toast, setToast] = useState('')
  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2200)
  }
  return (
    <div className="qr-display">
      <div className="qr-frame"><QRArt /></div>
      <strong>{code}</strong>
      <span>Use this code at any APCycle drop-off point</span>
      <div className="qr-actions">
        <Button variant="secondary" size="sm" icon={<Download size={16} />} onClick={() => notify('QR code saved to your device')}>Download</Button>
        <Button variant="ghost" size="sm" icon={<Printer size={16} />} onClick={() => notify('Print dialog opened')}>Print</Button>
      </div>
      {toast && <div className="toast"><span><ShieldCheck size={18} />{toast}</span></div>}
    </div>
  )
}

function ProgressBar({ value }: { value: number }) {
  return <div className="progress" aria-label={`${value}% complete`}><span style={{ width: `${value}%` }} /></div>
}

function AuthLayout({ children, view }: { children: ReactNode; view: AuthView }) {
  return (
    <main className="auth-layout">
      <aside className="auth-art">
        <div className="auth-art-top"><Logo light /><span>APU Sustainability Initiative</span></div>
                <div className="auth-visual">
          <h1>Drop it. Track it.<br />Give it a second life.</h1>
          <p>Hand in old devices at a campus booth and follow each one from drop-off to reuse, repair or recycling.</p>
          <ol className="journey" aria-label="How a device moves through APCycle">
            <li><span className="journey-node"><QrCode size={18} /></span><span><strong>Registered</strong><small>You tag the device with its APCycle QR</small></span></li>
            <li><span className="journey-node"><PackageCheck size={18} /></span><span><strong>Collected</strong><small>A collector receives it at the booth</small></span></li>
            <li><span className="journey-node"><ShieldCheck size={18} /></span><span><strong>Assessed</strong><small>A technician checks what can be saved</small></span></li>
            <li className="journey-end"><span className="journey-node"><Recycle size={18} /></span><span><strong>Second life</strong><small>Reused, repaired or responsibly recycled</small></span></li>
          </ol>
          
        </div>
        <div className="auth-impact">
          <span><strong>2,480+</strong><small>Items recovered</small></span>
          <i />
          <span><strong>8.2 tonnes</strong><small>E-waste diverted</small></span>
          <i />
          <span><strong>94%</strong><small>Recovery rate</small></span>
        </div>
      </aside>
      <section className="auth-content">
        <div className="mobile-auth-logo"><Logo /></div>
        <div className={`auth-card auth-card--${view}`}>{children}</div>
        <p className="auth-footer">© 2026 Asia Pacific University <button>Privacy</button> <button>Help</button></p>
      </section>
    </main>
  )
}

function Login({ onNavigate, onLogin }: { onNavigate: (v: AuthView) => void; onLogin: (r: Role) => void }) {
  const [role, setRole] = useState<Role>('Campus User')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget as HTMLFormElement)
    if (!String(data.get('identity')).trim()) {
      setError('Please enter your APU ID or email address.')
      return
    }
    setLoading(true)
    window.setTimeout(() => onLogin(role), 650)
  }
  return (
    <>
      <div className="auth-heading">
        <h2>Welcome back</h2>
        <p>Sign in to continue to your APCycle account.</p>
      </div>
      <form onSubmit={submit} className="auth-form">
        <Field label="Email or APU ID" name="identity" placeholder="e.g. TP089491 or name@mail.apu.edu.my" error={error} onChange={() => setError('')} />
        <Field
          label="Password"
          name="password"
          placeholder="Enter your password"
          type={showPassword ? 'text' : 'password'}
          defaultValue="password123"
          action={<button type="button" className="icon-button input-eye" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
        />
        <div className="form-row">
          <Checkbox label="Remember me" checked={remember} onChange={() => setRemember(!remember)} />
          <button type="button" className="link-button" onClick={() => onNavigate('forgot')}>Forgot password?</button>
        </div>
        <Button full size="lg" loading={loading}>Sign in</Button>
      </form>
      <div className="divider"><span>Demo access</span></div>
      <div className="role-switcher">
        <span>Sign in as:</span>
        <div className="role-grid">
          {(Object.keys(roleDetails) as Role[]).map((item) => {
            const Icon = roleDetails[item].icon
            return <button key={item} className={role === item ? 'active' : ''} onClick={() => setRole(item)}><Icon size={17} /><span>{item}</span></button>
          })}
        </div>
      </div>
      <p className="auth-switch">New to APCycle? <button onClick={() => onNavigate('register')}>Create an account</button></p>
    </>
  )
}

function Register({ onNavigate }: { onNavigate: (v: AuthView) => void }) {
  const [showPassword, setShowPassword] = useState(false)
  const [terms, setTerms] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (terms) onNavigate('register-success')
  }
  return (
    <>
      <button className="back-link" onClick={() => onNavigate('login')}><ChevronLeft size={17} /> Back to sign in</button>
      <div className="auth-heading auth-heading--left">
        <h2>Create your account</h2>
        <p>Join APU’s e-waste recycling community.</p>
      </div>
      <form onSubmit={submit} className="auth-form form-grid">
        <Field label="APU ID" placeholder="e.g. TP089491" defaultValue="TP089491" hint="Your student or staff identification number" />
        <Field label="Full name" placeholder="As shown on your APU ID" />
        <div className="grid-full"><Field label="APU email" type="email" placeholder="name@mail.apu.edu.my" error={submitted ? 'Use your official APU email address.' : undefined} /></div>
        <div className="grid-full">
          <Field label="Password" type={showPassword ? 'text' : 'password'} placeholder="Create a strong password" action={<button type="button" className="icon-button input-eye" onClick={() => setShowPassword(!showPassword)}><Eye size={18} /></button>} />
          <div className="password-strength"><ProgressBar value={72} /><span><strong>Good</strong> · Use 8+ characters, a number and symbol</span></div>
        </div>
        <div className="grid-full"><Field label="Confirm password" type="password" placeholder="Enter password again" /></div>
        <div className="grid-full">
          <Checkbox checked={terms} onChange={() => setTerms(!terms)} label={<>I agree to APCycle’s <button type="button" className="inline-link">Terms of Use</button> and <button type="button" className="inline-link">Privacy Policy</button>.</>} />
          {submitted && !terms && <span className="field-error terms-error">You must agree before creating an account.</span>}
        </div>
        <div className="grid-full"><Button full size="lg">Create account</Button></div>
      </form>
      <p className="auth-switch">Already have an account? <button onClick={() => onNavigate('login')}>Sign in</button></p>
    </>
  )
}

function SuccessScreen({ onDashboard }: { onDashboard: () => void }) {
  return (
    <div className="success-screen">
      <span className="success-check"><ShieldCheck size={30} /></span>
      <h2>You’re all set, Aisyah!</h2>
      <p>Your APCycle account is ready. Save your personal QR code for fast, contactless drop-offs.</p>
      <Card><p className="card-kicker">Your account QR code</p><QRDisplay /></Card>
      <Button full size="lg" onClick={onDashboard}>Go to dashboard <ChevronRight size={18} /></Button>
    </div>
  )
}

function Recovery({ view, onNavigate }: { view: AuthView; onNavigate: (v: AuthView) => void }) {
  const isInbox = view === 'inbox'
  const isReset = view === 'reset'
  const isSuccess = view === 'reset-success'
  if (isInbox || isSuccess) return (
    <div className="simple-state">
      <span className="state-icon">{isSuccess ? <ShieldCheck size={30} /> : <Bell size={28} />}</span>
      <h2>{isSuccess ? 'Password updated' : 'Check your inbox'}</h2>
      <p>{isSuccess ? 'Your password has been reset successfully. You can now sign in with your new password.' : <>We sent password reset instructions to <strong>ai••••@mail.apu.edu.my</strong>. The link expires in 15 minutes.</>}</p>
      <Button full size="lg" onClick={() => onNavigate(isSuccess ? 'login' : 'reset')}>{isSuccess ? 'Back to sign in' : 'Open demo reset link'}</Button>
      {!isSuccess && <button className="link-button">Didn’t receive it? Send again</button>}
    </div>
  )
  return (
    <>
      <button className="back-link" onClick={() => onNavigate('login')}><ChevronLeft size={17} /> Back to sign in</button>
      <div className="auth-heading auth-heading--left">
        <h2>{isReset ? 'Create new password' : 'Forgot your password?'}</h2>
        <p>{isReset ? 'Choose a strong password you haven’t used before.' : 'No worries. Enter your APU email and we’ll send you reset instructions.'}</p>
      </div>
      <form className="auth-form" onSubmit={(e) => { e.preventDefault(); onNavigate(isReset ? 'reset-success' : 'inbox') }}>
        {isReset ? <>
          <Field label="New password" type="password" placeholder="Enter new password" />
          <Field label="Confirm new password" type="password" placeholder="Enter password again" />
        </> : <Field label="APU email" type="email" placeholder="name@mail.apu.edu.my" defaultValue="aisyah@mail.apu.edu.my" />}
        <Button full size="lg">{isReset ? 'Reset password' : 'Send reset link'}</Button>
      </form>
    </>
  )
}

function StatCard({ icon, value, label, trend, tone }: { icon: ReactNode; value: string; label: string; trend: string; tone: string }) {
  return <Card className="stat-card"><div className={`stat-icon stat-icon--${tone}`}>{icon}</div><div><strong>{value}</strong><span>{label}</span><small>{trend}</small></div></Card>
}

type CampusPage = 'Dashboard' | 'My QR' | 'My Items' | 'Rewards' | 'Leaderboard' | 'Guide' | 'Profile' | 'Notifications'

const campusItems = [
  { id: 'APC-2026-00123', name: 'Dell XPS 13', category: 'Laptop', date: '12 Nov 2025', booth: 'Booth A – Block E', status: 'Reusable', points: 30, weight: '1.3 kg', co2: '3.2 kg' },
  { id: 'APC-2026-00119', name: 'Swollen power bank', category: 'Battery', date: '08 Nov 2025', booth: 'Booth B – Atrium', status: 'Not Accepted', points: 0, weight: '0.4 kg', co2: '0 kg' },
  { id: 'APC-2026-00108', name: 'iPhone 11', category: 'Mobile phone', date: '29 Oct 2025', booth: 'Booth A – Block E', status: 'In Repair', points: 20, weight: '0.2 kg', co2: '1.8 kg' },
  { id: 'APC-2026-00097', name: 'Logitech keyboard', category: 'Accessory', date: '18 Oct 2025', booth: 'Booth C – Library', status: 'Recycled', points: 10, weight: '0.7 kg', co2: '0.9 kg' },
  { id: 'APC-2026-00081', name: 'Samsung tablet', category: 'Tablet', date: '02 Oct 2025', booth: 'Booth A – Block E', status: 'Under Assessment', points: 15, weight: '0.5 kg', co2: '1.1 kg' },
]

/** Outcome tone shared by item icons and list rows. */
function itemTone(status: string) {
  return status === 'Not Accepted' ? 'danger'
    : ['In Repair', 'Under Assessment', 'Repairable', 'Handed Over', 'Registered'].includes(status) ? 'progress' : 'good'
}

function ItemIcon({ category, status }: { category: string; status?: string }) {
  const Icon = category === 'Laptop' ? Laptop : category === 'Mobile phone' ? Smartphone : category === 'Tablet' ? Tablet : category === 'Battery' ? Zap : MousePointer2
  const tone = status ? itemTone(status) : ''
  return <span className={`item-icon ${tone ? `item-icon--${tone}` : ''}`}><Icon size={19} /></span>
}

function PageHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className={`page-heading ${description ? '' : 'page-heading--bare'}`}><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>
}

function Tabs({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (tab: string) => void }) {
  return <div className="tabs">{tabs.map((tab) => <button key={tab} className={active === tab ? 'active' : ''} onClick={() => onChange(tab)}>{tab}</button>)}</div>
}

function CampusDashboard({ navigate, inQueue }: { navigate: (page: CampusPage) => void; inQueue: boolean }) {
  const { data, tier } = useAppState()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return <>
    {inQueue && <button className="queue-banner" onClick={() => navigate('My QR')}><span className="live-dot" /> <strong>You’re #3 in the queue</strong><span>at Booth A, Block E</span><span className="queue-link">View queue <ChevronRight size={16} /></span></button>}
    <div className="welcome-row campus-welcome"><div><h2>{greeting}, Michelle 👋</h2></div><div className="welcome-actions"><Button variant="secondary" className="qr-entry" icon={<QrCode size={17} />} onClick={() => navigate('My QR')}>Show my QR</Button><Button icon={<Users size={17} />} onClick={() => navigate('My QR')}>Join the queue</Button></div></div>

    <section className="tier-strip" aria-label="Your reward tier">
        <span className={`tier-medal tier-medal--${tier.name.toLowerCase()}`}><Medal size={26} /></span>
        <div className="tier-strip-main">
          <p>You’re a <strong className={`tier-word tier-word--${tier.name.toLowerCase()}`}>{tier.name}</strong> recycler <span className="tier-gain">+60 points this month</span></p>
          <div className="tier-strip-progress"><div className="tier-bar"><ProgressBar value={tier.progress} />{tier.next && <span className="tier-bar-goal" title={`${tier.next} at ${tier.nextAt?.toLocaleString()} points`}><Crown size={11} /></span>}</div><span><b>{data.user.lifetimePoints.toLocaleString()}</b>{tier.nextAt ? ` / ${tier.nextAt.toLocaleString()} points` : ' points'}</span></div>
          <small>{tier.next ? <>{tier.remaining.toLocaleString()} points to <b className={`tier-word tier-word--${tier.next.toLowerCase()}`}>{tier.next}</b>, about {Math.max(1, Math.ceil(tier.remaining / 60))} more items.</> : 'You’ve reached the top tier. Thank you!'}</small>
        </div>
        <div className="tier-strip-badges">
          <p>Badges earned</p>
          <div>
            <span className="earned badge--leaf" title="First drop-off"><Leaf /></span>
            <span className="earned badge--recycle" title="10 items recycled"><Recycle /></span>
            <span className="earned badge--energy" title="Fast handover"><Zap /></span>
            <span title="Reach Gold to unlock"><Crown /></span>
          </div>
        </div>
        <Button variant="secondary" onClick={() => navigate('Rewards')}>See rewards</Button>
    </section>

    <div className="stats-grid stats-grid--three stats-bento">
      <StatCard icon={<PackageCheck />} value="14 items" label="Total handed in" trend="3 still being checked" tone="items" />
      <StatCard icon={<Recycle />} value="8.6 kg" label="E-waste kept from landfill" trend="+1.3 kg this month" tone="waste" />
      <StatCard icon={<Leaf />} value="12.4 kg" label="CO₂ saved" trend="Like planting 1 tree" tone="carbon" />
    </div>

    <div className="campus-dashboard-grid">
      <Card className="recent-list-card">
        <div className="section-heading"><div><h3>Recent items</h3></div><Button variant="ghost" size="sm" onClick={() => navigate('My Items')}>View all <ChevronRight size={16} /></Button></div>
        <div className="recent-list">{campusItems.map((item) => <button key={item.id} className={`row--${itemTone(item.status)}`} onClick={() => navigate('My Items')}><ItemIcon category={item.category} status={item.status} /><span><strong>{item.name}</strong><small><span className="item-id">{item.id} · </span>{item.date}</small></span><StatusBadge>{item.status}</StatusBadge><ChevronRight size={17} /></button>)}</div>
      </Card>
    </div>
  </>
}


function QueueScreen({ inQueue, setInQueue, startJoin }: { inQueue: boolean; setInQueue: (v: boolean) => void; startJoin: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return <>
    <div className="qr-page">
    <PageHeading title="My QR & Queue" description="Show this at any booth, or save your spot in the queue." />
    <div className="qr-queue-stack">
      {inQueue
        ? <div className="queue-status queue-status--active" role="status">
            <span className="queue-status-icon"><span className="live-dot" /></span>
            <p><strong>You’re <b className="queue-pos">#3</b> at Booth A, Block E</strong><small><Clock size={13} /> About 6–8 min · 2 ahead of you</small></p>
            <Button variant="secondary" size="sm" onClick={() => setConfirm(true)}>Leave queue</Button>
          </div>
        : <div className="queue-status" role="status">
            <span className="queue-status-icon"><Users size={18} /></span>
            <p><strong>You’re not in a queue</strong><small>Heading to a booth? Scan its QR code and we’ll hold your place.</small></p>
            <Button size="sm" icon={<ScanLine size={16} />} onClick={startJoin}>Join queue</Button>
          </div>}
      <Card className="account-qr-card qr-pass">
        <div className="large-qr" aria-label="Your APCycle account QR code"><QRArt /></div>
        <h3>Michelle Lee</h3><p>TP089491</p>
        <small className="qr-tip"><Lightbulb size={14} /> Tip: turn up your screen brightness for faster scanning</small>
      </Card>
    </div>
    </div>
    <Modal open={confirm} title="Leave this queue?" onClose={() => setConfirm(false)} actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>Stay in queue</Button><Button variant="danger" onClick={() => { setInQueue(false); setConfirm(false) }}>Leave queue</Button></>}>
      <p className="confirm-copy">You’ll lose your current position and will need to scan the booth QR again to rejoin.</p>
    </Modal>
  </>
}

function JoinQueueFlow({ open, onClose, onComplete }: { open: boolean; onClose: () => void; onComplete: () => void }) {
  const [step, setStep] = useState(1)
  const [understood, setUnderstood] = useState(false)
  const close = () => { setStep(1); setUnderstood(false); onClose() }
  return <Modal open={open} title={step === 1 ? 'Before you join' : step === 2 ? 'Scan the booth QR code' : 'You’re in the queue'} onClose={close}>
    {step === 1 && <div className="policy-step"><span className="policy-icon"><AlertTriangle /></span><h3>Non-returnable drop-off policy</h3><p>Items dropped off <mark>cannot be returned</mark> under any circumstances.</p><ul className="policy-points"><li><Check size={15} /> Back up and wipe your personal data</li><li><Check size={15} /> Ownership transfers once a collector accepts it</li></ul><label className={`policy-agree ${understood ? 'checked' : ''}`}><input type="checkbox" checked={understood} onChange={() => setUnderstood(!understood)} /><span className="policy-agree-box">{understood && <Check size={14} />}</span><span>I understand and agree to the non-returnable policy</span></label><Button full disabled={!understood} onClick={() => setStep(2)}>Continue to scanner</Button></div>}
    {step === 2 && <div className="scanner"><p className="scan-help">Point your camera at the QR code displayed at the booth.</p><div className="scanner-view"><Camera size={42} /><i /><span>Booth QR will fit inside this frame</span></div><Button full onClick={() => { setStep(3); onComplete() }}>Simulate scan</Button><button className="link-button">Enter booth code manually</button></div>}
    {step === 3 && <div className="join-success"><span><ShieldCheck /></span><h3>You joined the queue at Booth A</h3><p>You’re currently <strong>#3</strong>. We’ll let you know when it’s almost your turn.</p><Button full onClick={close}>Go to My QR</Button></div>}
  </Modal>
}

function ItemsScreen() {
  const [tab, setTab] = useState('All')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<(typeof campusItems)[number] | null>(null)
  const filtered = campusItems.filter((item) => {
    const statusMatch = tab === 'All' || (tab === 'In Progress' ? ['Under Assessment', 'In Repair'].includes(item.status) : tab === 'Reused' ? item.status === 'Reusable' : item.status === tab)
    return statusMatch && `${item.name} ${item.id}`.toLowerCase().includes(search.toLowerCase())
  })
  if (selected) return <ItemDetail item={selected} onBack={() => setSelected(null)} />
  return <>
    <PageHeading title="My Items" />
    <Card className="items-card">
      <div className="items-controls"><Tabs tabs={['All', 'In Progress', 'Reused', 'Recycled', 'Not Accepted']} active={tab} onChange={setTab} /><label className="search-box"><Search size={17} /><input placeholder="Search ID or item..." value={search} onChange={(e) => setSearch(e.target.value)} /></label></div>
      {!!filtered.length && <div className="items-head" aria-hidden="true"><span>Item</span><span>Submitted</span><span>Booth</span><span>Status and reward</span><span /></div>}
      <div className="items-list">{filtered.map((item) => <button key={item.id} onClick={() => setSelected(item)} aria-label={`View tracking details for ${item.name}`}>
        <span className="item-cell-main"><ItemIcon category={item.category} status={item.status} /><span className="item-primary"><strong>{item.name}</strong><small>{item.id}</small></span></span>
        <span className="item-date">{item.date}</span>
        <span className="item-booth"><MapPin size={14} />{item.booth}</span>
        <span className="item-outcome"><StatusBadge>{item.status}</StatusBadge><span className="points-earned">+{item.points} pts</span></span>
        <ChevronRight size={17} className="item-chevron" />
      </button>)}</div>
      {!filtered.length && <div className="empty-state"><Search size={28} /><strong>No matching items</strong><span>Try another filter or search term.</span></div>}
    </Card>
  </>
}

function ItemDetail({ item, onBack }: { item: (typeof campusItems)[number]; onBack: () => void }) {
  const [tagOpen, setTagOpen] = useState(false)
  const rejected = item.status === 'Not Accepted'
  const journey: [string, string, string][] = rejected
    ? [['Registered by Collector Ahmad', '12 Nov', '10:14'], ['Handed over for initial inspection', '12 Nov', '15:02'], ['Assessment: Not Accepted', '15 Nov', '09:30']]
    : [['Registered by Collector Ahmad', '12 Nov', '10:14'], ['Handed over to Technician Lim', '12 Nov', '15:02'], ['Assessed: Repairable', '15 Nov', '09:30'], ['Repaired and quality checked', '16 Nov', '09:30'], ['Allocated for reuse', '17 Nov', '09:30']]
  const lastUpdated = `${journey[journey.length - 1][1]} ${item.date.split(' ').pop()}`
  const details = [['Category', item.category], ['Weight', item.weight], ['Submitted', item.date], ['Drop-off', item.booth]]
  return <>
    <button className="back-link detail-back" onClick={onBack}><ChevronLeft size={17} /> Back to all items</button>
    <div className="detail-header">
      <ItemIcon category={item.category} />
      <div className="detail-title"><h2>{item.name}</h2><p>{item.id}</p></div>
      <div className="detail-header-side">
        <StatusBadge>{item.status}</StatusBadge>
        <button className="tag-button" onClick={() => setTagOpen(true)} title="View item tag" aria-label="View item tag"><span className="tag-thumb"><QRArt value={item.id} /></span>View item tag</button>
      </div>
    </div>
    {rejected && <div className="danger-box"><AlertTriangle size={20} /><div><strong>This item was not accepted</strong><p>The battery casing was swollen and brought without a safety seal. This item cannot be returned.</p></div></div>}
    <div className="item-detail-grid">
      <Card className="info-card">
        <div className="section-heading"><div><h3>Item information</h3><p>What you handed in and where</p></div></div>
        <dl className="detail-fields">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="impact-banner">
          <div><span><Coins size={18} /></span><p><strong>{item.points} points</strong><small>earned for this item</small></p></div>
          <div><span><Leaf size={18} /></span><p><strong>{item.co2}</strong><small>CO₂ saved</small></p></div>
        </div>
      </Card>
      <Card className="timeline-card item-journey"><div className="section-heading"><div><h3>Item journey</h3><p>Last updated {lastUpdated}</p></div></div>
        <div className="timeline">{journey.map(([event, day, time], index) => {
          const current = index === journey.length - 1
          return <div className={current ? 'current' : 'done'} key={event}><i>{current ? (rejected ? <X size={14} strokeWidth={3} /> : <PackageCheck size={14} />) : <Check size={14} strokeWidth={3} />}</i><span><strong>{event}</strong><small>{day} · {time}</small></span></div>
        })}</div>
      </Card>
    </div>
    <Modal open={tagOpen} title="Item tag" onClose={() => setTagOpen(false)}>
      <div className="tag-modal"><div className="large-qr"><QRArt value={item.id} /></div><strong>{item.name}</strong><p>{item.id}</p></div>
    </Modal>
  </>
}

const REWARD_ICONS: Record<RewardIconKey, typeof Gift> = { tumbler: CircleDollarSign, tote: Gift, voucher: Award, organizer: Box }

function RewardsScreen({ notify, onEarnMore }: { notify: (message: string) => void; onEarnMore?: () => void }) {
  const { data, redeem, pending } = useAppState()
  const [tab, setTab] = useState('Catalogue')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [claim, setClaim] = useState<Redemption | null>(null)
  const [sort, setSort] = useState('Recommended')
  void onEarnMore
  const balance = data.user.availablePoints
  const selected = data.rewards.find((r) => r.id === selectedId) ?? null
  const stockLevel = (n: number) => n === 0 ? 'out' : n <= 3 ? 'critical' : n <= 6 ? 'low' : 'ok'
  const shown = [...data.rewards]
    .filter((item) => sort !== 'Can redeem now' || (item.cost <= balance && item.stock > 0))
    .sort((x, y) => sort === 'Points: low to high' ? x.cost - y.cost : sort === 'Points: high to low' ? y.cost - x.cost : 0)
  const close = () => { if (!pending) { setSelectedId(null); setError('') } }
  const confirm = async () => {
    if (!selected) return
    setError('')
    try {
      const redemption = await redeem(selected.id)
      setSelectedId(null)
      setClaim(redemption)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    }
  }
  return <>
    <PageHeading title="Rewards" action={<div className="rewards-tabs"><Tabs tabs={['Catalogue', 'My Redemptions']} active={tab === 'Points History' ? '' : tab} onChange={setTab} /></div>} />
    {tab !== 'My Redemptions' && <div className="points-hero">
      <div className="points-hero-main">
        <p><Leaf size={16} /> <span className="hero-label-full">Available Green Points</span><span className="hero-label-short">Green Points</span></p>
        <h2>{balance.toLocaleString()}</h2>
      </div>
      {tab === 'Points History'
        ? <button className="points-hero-cta" onClick={() => setTab('Catalogue')}>Back to catalogue</button>
        : <button className="points-hero-cta" onClick={() => setTab('Points History')}>Points history <ArrowUpRight size={14} /></button>}
    </div>}
    {tab === 'Catalogue' && <div className="rewards-sortbar"><label className="rewards-sort"><select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort rewards">{['Recommended', 'Can redeem now', 'Points: low to high', 'Points: high to low'].map((o) => <option key={o} value={o}>Sort: {o}</option>)}</select><ChevronDown size={16} /></label></div>}
    {tab === 'Catalogue' && <div className="reward-grid">{shown.map((item) => {
      const RewardIcon = REWARD_ICONS[item.icon] ?? Gift
      const level = stockLevel(item.stock)
      const short = item.cost - balance
      return <Card className={`reward-card reward-card--${item.category.toLowerCase().replace(/[^a-z]+/g, '-')}`} key={item.id}>
        <div className="reward-image">
          <span className="reward-category"><span className="cat-full">{item.category}</span><span className="cat-short">{item.category === 'Merchandise' ? 'Merch' : item.category}</span></span>
          <span className={`stock-pill stock-pill--${level}`}>{level === 'out' ? 'Sold out' : level === 'critical' ? <><Zap size={12} /> Only {item.stock} left</> : `${item.stock} left`}</span>
          <span className="reward-icon"><RewardIcon /></span>
        </div>
        <div>
          <h3>{item.name}</h3>
          <p className="reward-note">{item.description}</p>
          <strong><Leaf size={15} /> {item.cost.toLocaleString()} points</strong>
          <Button full disabled={short > 0 || item.stock === 0} onClick={() => { setError(''); setSelectedId(item.id) }}>{item.stock === 0 ? 'Out of stock' : short > 0 ? <><Lock size={14} /> <span className="lbl-full">Need {short.toLocaleString()} more points</span><span className="lbl-short">Need {short.toLocaleString()} pts</span></> : 'Redeem'}</Button>
        </div>
      </Card>
    })}{!shown.length && <div className="empty-state"><Gift size={28} /><strong>Nothing to redeem yet</strong><span>Recycle a few more items to unlock rewards.</span></div>}</div>}
    {tab === 'My Redemptions' && <Card className="activity-card">{data.redemptions.length
      ? <div className="table-wrap"><table><thead><tr><th>Reward</th><th>Redeemed</th><th>Points</th><th>Status</th><th><span className="sr-only">Code</span></th></tr></thead><tbody>{data.redemptions.map((r) => <tr key={r.id}><td><strong>{r.rewardName}</strong><small>{r.claimCode}</small></td><td>{formatDate(r.createdAt)}</td><td>{r.cost.toLocaleString()}</td><td><StatusBadge>{r.status}</StatusBadge></td><td className="redemption-action">{r.status !== 'Claimed' && <Button size="sm" variant="secondary" icon={<QrCode size={15} />} onClick={() => setClaim(r)}>Show code</Button>}</td></tr>)}</tbody></table></div>
      : <div className="empty-state"><Gift size={28} /><strong>No redemptions yet</strong><span>Rewards you redeem will show up here.</span></div>}</Card>}
    {tab === 'Points History' && <Card className="points-history">{data.pointsHistory.map((entry) => <div key={entry.id}><span className={entry.delta >= 0 ? 'positive' : 'negative'}>{formatPoints(entry.delta)}</span><p><strong>{entry.description}</strong><small>{formatDate(entry.createdAt)}</small></p><Leaf size={18} /></div>)}</Card>}
    <Modal open={!!selected} title="Confirm redemption" onClose={close} actions={<><Button variant="secondary" disabled={pending} onClick={close}>Cancel</Button><Button loading={pending} disabled={pending} onClick={confirm}>{pending ? 'Redeeming' : 'Confirm redemption'}</Button></>}>
      {selected && <div className="redeem-confirm">
        <Gift size={35} />
        <p>Redeem <strong>{selected.name}</strong> for <strong>{selected.cost.toLocaleString()} points</strong>?</p>
        <dl className="redeem-summary">
          <div><dt>Available now</dt><dd>{balance.toLocaleString()}</dd></div>
          <div><dt>After redeeming</dt><dd>{(balance - selected.cost).toLocaleString()}</dd></div>
        </dl>
        <small>{selected.fulfillment === 'digital' ? `You’ll get a code to show at ${selected.claimLocation.toLowerCase()}.` : `You’ll get a code to collect it at the ${selected.claimLocation}.`} Your tier stays the same.</small>
        {error && <p className="field-error" role="alert">{error}</p>}
      </div>}
    </Modal>
    <Modal open={!!claim} title={claim?.fulfillment === 'digital' ? 'Your voucher is ready' : 'Your reward is ready'} onClose={() => setClaim(null)} actions={<><Button variant="secondary" onClick={() => { setClaim(null); setTab('My Redemptions') }}>View my redemptions</Button><Button onClick={() => setClaim(null)}>Done</Button></>}>
      {claim && <div className="claim-ticket">
        <span className={`status status--${claim.status.toLowerCase().replaceAll(' ', '-')}`}>{claim.status}</span>
        <div className="large-qr"><QRArt value={claim.claimCode} /></div>
        <strong className="claim-code">{claim.claimCode}</strong>
        <p><b>{claim.rewardName}</b></p>
        <p>{claim.fulfillment === 'digital'
          ? <>Show this code at <b>{claim.claimLocation.toLowerCase()}</b>. The cashier scans it and your RM10 is applied.</>
          : <>Bring this code to the <b>{claim.claimLocation}</b> to collect your item.</>}</p>
        <small>You can find this code any time under My Redemptions.</small>
      </div>}
    </Modal>
  </>
}

function LeaderboardScreen() {
  const [period, setPeriod] = useState('This Month')
  const [group, setGroup] = useState('All')
  const people = [['4', 'Irfan Hakim', 'Gold', '1,820', '13.2'], ['5', 'Siti Nur', 'Gold', '1,710', '11.8'], ['6', 'Jason Wong', 'Silver', '1,590', '10.4'], ['12', 'Michelle Lee', 'Silver', '1,240', '8.6'], ['13', 'Arjun Patel', 'Silver', '1,190', '8.1']]
  return <>
    <PageHeading title="Leaderboard" />
    <div className="leader-controls"><Tabs tabs={['This Month', 'All Time']} active={period} onChange={setPeriod} /><select value={group} onChange={(e) => setGroup(e.target.value)}><option>All</option><option>Students</option><option>Staff</option></select></div>
    <div className="podium">
      <Card className="podium-person second"><Avatar name="Nur Aina" /><Medal className="podium-medal" /><strong>Nur Aina</strong><span>2,320 pts</span><i>2</i></Card>
      <Card className="podium-person first"><span className="crown"><Crown /></span><Avatar name="Daniel Tan" /><Medal className="podium-medal" /><strong>Daniel Tan</strong><span>2,680 pts</span><i>1</i></Card>
      <Card className="podium-person third"><Avatar name="Chloe Ong" /><Medal className="podium-medal" /><strong>Chloe Ong</strong><span>2,150 pts</span><i>3</i></Card>
    </div>
    <Card className="rank-table"><div className="rank-head"><span>Rank</span><span>Member</span><span>Tier</span><span>Points</span><span>Recycled</span></div>{people.map(([rank, name, tier, points, kg]) => <div className={name === 'Michelle Lee' ? 'current-user' : ''} key={name}><strong>#{rank}</strong><span><Avatar name={name} small /><b>{name}</b>{name === 'Michelle Lee' && <small>You</small>}</span><span className={`tier-label ${tier.toLowerCase()}`}>{tier === 'Gold' && <Crown size={12} />}{tier}</span><b>{points}</b><span className="rank-recycled"><Leaf size={14} />{kg} kg</span></div>)}</Card>
    <div className="your-rank"><Trophy size={19} /><span>Your rank: <strong>#12</strong></span><small>You’re 90 points away from #11</small></div>
  </>
}

function GuideScreen() {
  const [open, setOpen] = useState('How to prepare your device')
  const accepted = [{ n: 'Phones', i: Smartphone, t: 'Wipe data first' }, { n: 'Laptops', i: Laptop, t: 'Include charger if any' }, { n: 'Batteries', i: Zap, t: 'Tape terminals' }, { n: 'Chargers & cables', i: Cable, t: '' }, { n: 'Accessories', i: MousePointer2, t: '' }, { n: 'Tablets', i: Tablet, t: 'Wipe data first' }]
  const today = new Date().getDay()
  const booths: [string, string, number[]][] = [['Booth A – Block E', 'Mon–Fri · 10:00–17:00', [1, 2, 3, 4, 5]], ['Booth B – Atrium', 'Tue & Thu · 11:00–16:00', [2, 4]], ['Booth C – Library', 'Wed · 12:00–18:00', [3]]]
  const accordions: Record<string, ReactNode> = {
    'How to prepare your device': <ol><li>Back up and securely wipe all personal data.</li><li>Remove your SIM and memory cards.</li><li>Tape exposed battery terminals before drop-off.</li></ol>,
    'Battery safety': <p>Place loose batteries in a clear bag and tape both terminals. Tell a collector immediately if a battery is hot, leaking, or swollen.</p>,
    'What happens to my item': <div className="lifecycle"><span>Drop off</span><ChevronRight /><span>Assess</span><ChevronRight /><span>Repair / Reuse</span><ChevronRight /><span>Recycle</span></div>,
  }
  return <>
    <PageHeading title="Disposal Guide" />
    <div className="policy-banner"><AlertTriangle /><div><strong>Non-returnable drop-off policy</strong><p>Once your item is accepted by a collector, it cannot be returned under any circumstances. Back up your data before handover.</p></div></div>
    <div className="guide-grid">
      <div>
        <h3 className="content-title">Accepted items</h3><div className="accepted-grid">{accepted.map(({ n, i: Icon, t }) => <Card key={n} className={t ? '' : 'accepted--bare'}><span><Icon /></span><div><strong>{n}</strong>{t && <small>{t}</small>}</div></Card>)}</div>
      </div>
      <Card className="not-accepted"><h3>Not accepted</h3><ul><li>Non-electronic household items</li><li>Leaking or swollen batteries brought unsealed</li><li>Large appliances and white goods</li><li>Medical equipment or contaminated devices</li><li>Loose fluorescent lamps</li></ul></Card>
    </div>
    <div className="guide-lower">
      <div><h3 className="content-title">Prepare for drop-off</h3><div className="accordion">{Object.entries(accordions).map(([title, content]) => <div className={open === title ? 'open' : ''} key={title}><button onClick={() => setOpen(open === title ? '' : title)}><span>{title}</span>{open === title ? <ChevronUp /> : <ChevronDown />}</button>{open === title && <div className="accordion-content">{content}</div>}</div>)}</div></div>
      <div><h3 className="content-title">Booths & opening hours</h3><div className="booth-list">{booths.map(([name, hours, days]) => <Card key={name} className={days.includes(today) ? '' : 'booth--closed'}><span><MapPin /></span><div><strong>{name}</strong><small>{hours}</small></div>{days.includes(today) ? <StatusBadge>Open</StatusBadge> : <span className="booth-closed-pill">Closed</span>}</Card>)}</div></div>
    </div>
  </>
}

function ProfileScreen({ notify }: { notify: (message: string) => void }) {
  const { data, tier } = useAppState()
  return <div className="profile-page">
    <PageHeading title="Profile" />
    <div className="profile-stack">
      <Card className="profile-header"><Avatar name="Michelle Lee" /><div><h3>Michelle Lee</h3><p>TP089491</p></div><span className="tier-pill tier-pill--silver"><Medal size={14} /> {tier.name} tier</span></Card>
      <div className="profile-forms">
        <Card><div className="section-heading profile-card-head"><span className="profile-head-icon"><User size={18} /></span><div><h3>Personal information</h3></div><Button onClick={() => notify('Your profile is up to date')}>Save changes</Button></div><div className="profile-fields"><div className="grid-full"><Field label="Full name" defaultValue="Michelle Lee" /></div><Field label="APU ID" defaultValue="TP089491" disabled /><Field label="APU email" defaultValue="michelle.lee@mail.apu.edu.my" disabled icon={<Mail size={16} />} /></div></Card>
        <Card><div className="section-heading profile-card-head"><span className="profile-head-icon"><ShieldCheck size={18} /></span><div><h3>Password & security</h3></div><Button variant="secondary" onClick={() => notify('Password changed. You’re all set.')}>Update password</Button></div><div className="profile-fields"><Field label="Current password" type="password" placeholder="Enter current password" /><Field label="New password" type="password" placeholder="At least 8 characters" /></div></Card>
      </div>
    </div>
  </div>
}

const NOTIFICATION_ICONS: Record<NotificationType, typeof Bell> = { items: Wrench, queue: Users, rewards: Gift }

function NotificationsScreen() {
  const { data, markAllNotificationsRead, markNotificationRead } = useAppState()
  const [filter, setFilter] = useState('All')
  const list = data.notifications.filter((n) => filter === 'All' || n.type === filter.toLowerCase())
  return <>
    <PageHeading title="Notifications" description="Everything that's happened with your items, queue and rewards." action={<Button variant="ghost" onClick={() => markAllNotificationsRead()}>Mark all as read</Button>} />
    <Tabs tabs={['All', 'Items', 'Queue', 'Rewards']} active={filter} onChange={setFilter} />
    <Card className="notification-page">
      {list.map((n) => {
        const Icon = n.severity === 'warning' ? AlertTriangle : NOTIFICATION_ICONS[n.type]
        return <div className={n.read ? '' : 'unread'} key={n.id} onClick={() => { if (!n.read) markNotificationRead(n.id) }}><span className={`notification-type ${n.type}`}><Icon /></span><p><strong>{n.title}</strong><span>{n.body}</span><small>{timeAgo(n.createdAt)}</small></p>{!n.read && <i />}</div>
      })}
      {!list.length && <div className="empty-state"><Bell size={28} /><strong>You’re all caught up</strong><span>New updates will appear here.</span></div>}
    </Card>
  </>
}

function CampusUserApp({ onSignOut }: { onSignOut: () => void }) {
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

type CollectorPage = 'Live Queue' | 'Receive Items' | 'Handover' | 'History'
type ReceiveStep = 'identify' | 'form' | 'success'

const queuePeople = [
  { name: 'Michelle Lee', id: 'TP089491', joined: '4:18 PM', waited: '12 min', role: 'Student', tier: 'Silver' },
  { name: 'Jason Wong', id: 'TP081205', joined: '4:22 PM', waited: '8 min', role: 'Student', tier: 'Gold' },
  { name: 'Nur Aina', id: 'TP077421', joined: '4:24 PM', waited: '6 min', role: 'Staff', tier: 'Gold' },
  { name: 'Arjun Patel', id: 'TP092811', joined: '4:27 PM', waited: '3 min', role: 'Student', tier: 'Bronze' },
  { name: 'Siti Nur', id: 'TP080113', joined: '4:29 PM', waited: '1 min', role: 'Student', tier: 'Silver' },
]

function CollectorPageHeading({ title, description, right }: { title: string; description: string; right?: ReactNode }) {
  return <div className="collector-page-heading"><div><h2>{title}</h2><p>{description}</p></div>{right}</div>
}

function LiveQueueBoard({ onReceive, notify }: { onReceive: () => void; notify: (message: string) => void }) {
  return <>
    <CollectorPageHeading title="Live Queue" description="Who's waiting at your booth right now." right={<label className="booth-selector"><MapPin size={18} /><span><small>Active booth</small><select><option>Booth A – Block E</option><option>Booth B – Atrium</option></select></span><ChevronDown size={17} /></label>} />
    <Card className="queue-overview">
      <div><span className="live-dot" /><small>Live now</small></div>
      <strong>5</strong><h3>people waiting</h3><p>Average wait time: 7 minutes</p>
    </Card>
    <Card className="now-serving">
      <div className="now-label"><span>Now serving</span><small>Joined at {queuePeople[0].joined}</small></div>
      <div className="now-person"><Avatar name={queuePeople[0].name} /><div><h3>{queuePeople[0].name}</h3><p>{queuePeople[0].id} · Student · Silver tier</p></div><span className="position-chip">#1</span></div>
      <div className="now-actions"><Button size="lg" icon={<PackageCheck size={20} />} onClick={onReceive}>Start receiving</Button><Button size="lg" variant="secondary" icon={<SkipForward size={20} />} onClick={() => notify('Michelle was moved to the end of the queue')}>Skip</Button></div>
    </Card>
    <div className="queue-list-heading"><div><h3>Up next</h3><p>4 people after the current visitor</p></div><Button size="lg" variant="secondary" onClick={onReceive}>Serve next <ChevronRight size={19} /></Button></div>
    <Card className="collector-queue-list">{queuePeople.slice(1).map((person, index) => <div key={person.id}><span className="queue-number">{index + 2}</span><Avatar name={person.name} small /><p><strong>{person.name}</strong><small>{person.id} · {person.role}</small></p><span className="joined-time"><small>Joined</small>{person.joined}</span><span className="waited-time"><Clock size={15} /> {person.waited}</span><button className="icon-button"><ChevronRight /></button></div>)}</Card>
  </>
}

function RejectionModal({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: () => void }) {
  const [reason, setReason] = useState('Not e-waste')
  return <Modal open={open} title="Reject item on the spot" onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={onSubmit}>Record rejection</Button></>}>
    <div className="rejection-form"><span className="rejection-warning"><UserX /></span><p>Choose the main reason. This records the attempt without creating an item.</p><div className="reason-chips">{['Not e-waste', 'Hazardous/leaking', 'Too large', 'Other'].map((item) => <button className={reason === item ? 'active' : ''} key={item} onClick={() => setReason(item)}>{item}</button>)}</div><label><span>Collector note {reason !== 'Other' && '(optional)'}</span><textarea placeholder="Add useful details for the user or admin..." /></label></div>
  </Modal>
}

function IdentifyUser({ onIdentified, notify }: { onIdentified: (anonymous?: boolean) => void; notify: (message: string) => void }) {
  const [tab, setTab] = useState('Scan QR')
  const [found, setFound] = useState(false)
  const [reject, setReject] = useState(false)
  return <>
    <CollectorPageHeading title="Receive Items" description="First, find out who's dropping off." />
    <div className="receive-progress"><span className="active"><i>1</i> Identify user</span><b /><span><i>2</i> Add items</span><b /><span><i>3</i> Complete</span></div>
    <Card className="identify-card">
      <Tabs tabs={['Scan QR', 'Enter APU ID', 'Anonymous Walk-in']} active={tab} onChange={(next) => { setTab(next); setFound(false) }} />
      <div className="identify-body">
        {tab === 'Scan QR' && !found && <div className="collector-scanner"><div className="scanner-view"><ScanLine size={49} /><i /><span>Hold the user’s account QR inside the frame</span></div><Button size="lg" full onClick={() => setFound(true)}>Simulate successful scan</Button></div>}
        {tab === 'Enter APU ID' && !found && <div className="manual-lookup"><span><Search size={30} /></span><h3>Find an APU account</h3><p>Enter the student or staff identification number.</p><Field label="APU ID" placeholder="e.g. TP089491" defaultValue="TP089491" /><Button size="lg" full icon={<Search size={19} />} onClick={() => setFound(true)}>Find user</Button></div>}
        {tab === 'Anonymous Walk-in' && !found && <div className="anonymous-state"><span><User size={31} /></span><h3>Anonymous walk-in</h3><p>No account details will be attached to this submission.</p><div className="info-note"><CircleHelp size={18} /> Anonymous submissions do not earn reward points.</div><Button size="lg" full onClick={() => onIdentified(true)}>Continue anonymously</Button></div>}
        {found && <div className="verified-user">
          <span className="verified-mark"><UserCheck /></span><h3>User verified</h3>
          <Card><Avatar name="Michelle Lee" /><div><strong>Michelle Lee</strong><span>TP089491</span><small>Student · Silver tier</small></div><span className="verified-chip"><Check /> Verified</span></Card>
          <div className="verified-actions"><Button size="lg" variant="danger" icon={<UserX size={19} />} onClick={() => setReject(true)}>Reject item on the spot</Button><Button size="lg" onClick={() => onIdentified()}>Continue to items <ChevronRight size={19} /></Button></div>
        </div>}
      </div>
    </Card>
    <RejectionModal open={reject} onClose={() => setReject(false)} onSubmit={() => { setReject(false); setFound(false); notify('Rejection recorded') }} />
  </>
}

type ReceiveRow = { id: number; category: string; quantity: number; note: string }

function QuantityStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div className="quantity-stepper"><button onClick={() => onChange(Math.max(1, value - 1))}><Minus /></button><strong>{value}</strong><button onClick={() => onChange(value + 1)}><Plus /></button></div>
}

function ReceivingForm({ onSubmit, onBack, anonymous }: { onSubmit: (count: number, rows: ReceiveRow[]) => void; onBack: () => void; anonymous: boolean }) {
  const [rows, setRows] = useState<ReceiveRow[]>([
    { id: 1, category: 'Mobile Phone', quantity: 2, note: '' },
    { id: 2, category: 'Laptop', quantity: 2, note: '' },
  ])
  const [policy, setPolicy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const categories = ['Mobile Phone', 'Laptop', 'Battery', 'Charger/Cable', 'Computer Accessory', 'Tablet', 'Other']
  const total = rows.reduce((sum, row) => sum + row.quantity, 0)
  const update = (id: number, patch: Partial<ReceiveRow>) => setRows(rows.map((row) => row.id === id ? { ...row, ...patch } : row))
  return <>
    <CollectorPageHeading title="Register Items" description="Add each item they're handing over." />
    <div className="receive-progress"><span className="done"><i><Check /></i> Identified</span><b className="done" /><span className="active"><i>2</i> Add items</span><b /><span><i>3</i> Complete</span></div>
    <div className="receiving-layout">
      <div>
        <Card className="user-summary-strip"><Avatar name={anonymous ? 'Anonymous Walk-in' : 'Michelle Lee'} /><p><strong>{anonymous ? 'Anonymous Walk-in' : 'Michelle Lee'}</strong><span>{anonymous ? 'No account · No reward points' : 'TP089491 · Student · Silver tier'}</span></p>{!anonymous && <span className="verified-chip"><Check /> Verified</span>}<Button variant="ghost" onClick={onBack}>Change</Button></Card>
        <div className="dynamic-rows">{rows.map((row, index) => <Card className="item-entry" key={row.id}>
          <div className="item-entry-head"><span>Item {index + 1}</span>{rows.length > 1 && <button onClick={() => setRows(rows.filter((item) => item.id !== row.id))}><Trash2 /> Remove</button>}</div>
          <div className="item-entry-fields"><label><span>Category</span><select value={row.category} onChange={(e) => update(row.id, { category: e.target.value })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label><label><span>Quantity</span><QuantityStepper value={row.quantity} onChange={(quantity) => update(row.id, { quantity })} /></label><label className="entry-note"><span>Note (optional)</span><input placeholder="Condition, brand, model..." value={row.note} onChange={(e) => update(row.id, { note: e.target.value })} /></label></div>
        </Card>)}</div>
        <button className="add-item-button" onClick={() => setRows([...rows, { id: Date.now(), category: 'Charger/Cable', quantity: 1, note: '' }])}><Plus /> Add another item</button>
      </div>
      <Card className="submission-summary">
        <h3>Submission summary</h3><div className="total-count"><span>{total}</span><p><strong>Total items</strong><small>across {rows.length} categories</small></p></div>
        <div className="summary-lines">{rows.map((row) => <div key={row.id}><span>{row.category}</span><strong>× {row.quantity}</strong></div>)}</div>
        <div className="policy-check"><Checkbox checked={policy} onChange={() => setPolicy(!policy)} label="User acknowledged non-returnable policy" /><p>Confirm the user understands that accepted items cannot be returned.</p></div>
        <Button size="lg" full disabled={!policy} onClick={() => setConfirm(true)}>Register {total} items</Button>
      </Card>
    </div>
    <Modal open={confirm} title={`Register ${total} items?`} onClose={() => setConfirm(false)} actions={<><Button variant="secondary" onClick={() => setConfirm(false)}>Review items</Button><Button onClick={() => onSubmit(total, rows)}>Confirm & register</Button></>}><div className="register-confirm"><span><ClipboardList /></span><p>This will create {total} unique item records for {anonymous ? 'this anonymous walk-in' : 'Michelle Lee'} and generate a printable QR label for each item.</p></div></Modal>
  </>
}

function SubmissionSuccess({ count, rows, onNext, notify }: { count: number; rows: ReceiveRow[]; onNext: () => void; notify: (message: string) => void }) {
  const labels = Array.from({ length: count }, (_, index) => ({ id: `APC-2026-${String(124 + index).padStart(5, '0')}`, category: rows[index % rows.length]?.category || 'Item' }))
  return <div className="submission-success">
    <div className="success-hero"><span><ShieldCheck /></span><h2>{count} items registered</h2><p>Michelle’s submission is complete. Queue updated: <strong>4 people waiting</strong>.</p></div>
    <div className="success-actions"><Button size="lg" variant="secondary" icon={<Printer />} onClick={() => notify('All QR labels sent to booth printer')}>Print all labels</Button><Button size="lg" onClick={onNext}>Next in queue <ChevronRight /></Button></div>
    <div className="label-grid">{labels.map((label) => <Card className="qr-label" key={label.id}><div><QRArt /></div><span><strong>{label.id}</strong><small>{label.category}</small></span><StatusBadge>Registered</StatusBadge></Card>)}</div>
  </div>
}

const handoverItems = [
  { id: 'APC-2026-00124', item: 'iPhone 12', category: 'Mobile Phone', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00125', item: 'Dell XPS 13', category: 'Laptop', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00126', item: 'Anker charger', category: 'Charger/Cable', user: 'Michelle Lee', time: '4:34 PM' },
  { id: 'APC-2026-00118', item: 'Samsung tablet', category: 'Tablet', user: 'Jason Wong', time: '3:52 PM' },
  { id: 'APC-2026-00117', item: 'Logitech mouse', category: 'Computer Accessory', user: 'Nur Aina', time: '3:41 PM' },
]

function HandoverScreen({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<string[]>(handoverItems.slice(0, 3).map((item) => item.id))
  const [search, setSearch] = useState('')
  const filtered = handoverItems.filter((item) => `${item.id} ${item.item}`.toLowerCase().includes(search.toLowerCase()))
  const toggle = (id: string) => setSelected(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
  return <>
    <CollectorPageHeading title="Handover to Technician" description="Bundle registered items and record custody transfer." />
    <div className="handover-layout">
      <Card className="handover-table">
        <div className="handover-toolbar"><label className="search-box"><Search /><input placeholder="Search item ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><Button size="lg" variant="secondary" icon={<ScanLine />}>Scan item QR to select</Button></div>
        <div className="select-all"><Checkbox checked={selected.length === handoverItems.length} onChange={() => setSelected(selected.length === handoverItems.length ? [] : handoverItems.map((item) => item.id))} label={`Select all · ${handoverItems.length} waiting`} /></div>
        <div className="handover-list">{filtered.map((item) => <label className={selected.includes(item.id) ? 'selected' : ''} key={item.id}><input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} /><ItemIcon category={item.category} /><p><strong>{item.item}</strong><small>{item.id} · {item.user}</small></p><span>{item.time}</span></label>)}</div>
      </Card>
      <Card className="handover-panel">
        <div className="panel-title"><span><ArrowRightLeft /></span><div><h3>Transfer details</h3><p>{selected.length} items selected</p></div></div>
        <label className="collector-field"><span>Select technician</span><select><option>Technician Lim</option><option>Technician Farah</option><option>Technician Kumar</option></select></label>
        <div className="technician-preview"><Avatar name="Technician Lim" small /><p><strong>Technician Lim</strong><small>Assessment Team · Available</small></p><span className="online-dot" /></div>
        <label className="collector-field"><span>Date & time</span><div className="field-with-icon"><CalendarDays /><input value="12 Nov 2025, 4:42 PM" readOnly /></div></label>
        <label className="collector-field"><span>Handover notes (optional)</span><textarea placeholder="Add handling notes..." /></label>
        <div className="handover-reminder"><ShieldCheck /> Both parties should verify the physical item count before confirming.</div>
        <Button size="lg" full disabled={!selected.length} onClick={() => { notify(`${selected.length} items handed over to Technician Lim`); setSelected([]) }}>Confirm handover ({selected.length} items)</Button>
      </Card>
    </div>
  </>
}

function CollectorHistory() {
  const [tab, setTab] = useState('Submissions')
  const records: Record<string, string[][]> = {
    Submissions: [['SUB-0481', 'Michelle Lee', '4 items', '12 Nov · 4:34 PM', 'Completed'], ['SUB-0480', 'Jason Wong', '2 items', '12 Nov · 3:52 PM', 'Completed'], ['SUB-0479', 'Nur Aina', '1 item', '12 Nov · 3:41 PM', 'Completed']],
    Handovers: [['HOV-0182', 'Technician Lim', '3 items', '12 Nov · 4:42 PM', 'Handed Over'], ['HOV-0181', 'Technician Farah', '6 items', '12 Nov · 2:20 PM', 'Handed Over'], ['HOV-0180', 'Technician Kumar', '4 items', '11 Nov · 5:02 PM', 'Handed Over']],
    Rejections: [['REJ-0072', 'Anonymous', 'Hazardous/leaking', '12 Nov · 1:18 PM', 'Rejected'], ['REJ-0071', 'Siti Nur', 'Not e-waste', '11 Nov · 3:47 PM', 'Rejected'], ['REJ-0070', 'Arjun Patel', 'Too large', '11 Nov · 11:21 AM', 'Rejected']],
  }
  return <>
    <CollectorPageHeading title="History" description="Review your booth activity and custody records." right={<label className="date-filter"><CalendarDays /><select><option>Today, 12 Nov</option><option>Last 7 days</option><option>This month</option></select></label>} />
    <Card className="history-card"><Tabs tabs={['Submissions', 'Handovers', 'Rejections']} active={tab} onChange={setTab} /><div className="table-wrap"><table><thead><tr><th>Record ID</th><th>{tab === 'Submissions' ? 'User' : tab === 'Handovers' ? 'Technician' : 'User'}</th><th>{tab === 'Rejections' ? 'Reason' : 'Items'}</th><th>Date & time</th><th>Status</th><th /></tr></thead><tbody>{records[tab].map((record) => <tr key={record[0]}><td><strong>{record[0]}</strong></td><td>{record[1]}</td><td>{record[2]}</td><td>{record[3]}</td><td><StatusBadge>{record[4]}</StatusBadge></td><td><button className="icon-button"><ChevronRight /></button></td></tr>)}</tbody></table></div><div className="pagination"><span>Showing 3 of 24 records</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div></Card>
  </>
}

function CollectorApp({ onSignOut }: { onSignOut: () => void }) {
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

type TechnicianPage = 'Assessment Inbox' | 'Scan Item' | 'Repairs' | 'Recycling Batches'
type Classification = 'Reusable' | 'Repairable' | 'Recyclable' | 'Not Accepted'

const assessmentItems = [
  { id: 'APC-2026-00124', category: 'Mobile Phone', name: 'iPhone 12', collector: 'Ahmad', time: '12 Nov · 4:42 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00125', category: 'Laptop', name: 'Dell XPS 13', collector: 'Ahmad', time: '12 Nov · 4:42 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00126', category: 'Charger/Cable', name: 'Anker charger', collector: 'Ahmad', time: '12 Nov · 4:42 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00118', category: 'Tablet', name: 'Samsung Galaxy Tab', collector: 'Farid', time: '12 Nov · 3:58 PM', status: 'Under Assessment' },
  { id: 'APC-2026-00117', category: 'Computer Accessory', name: 'Logitech mouse', collector: 'Ahmad', time: '12 Nov · 3:45 PM', status: 'Under Assessment' },
]

function TechnicianHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="technician-heading"><div><h2>{title}</h2><p>{description}</p></div>{action}</div>
}

function AssessmentInbox({ onAssess, onScan }: { onAssess: (item?: typeof assessmentItems[number]) => void; onScan: () => void }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All categories')
  const filtered = assessmentItems.filter((item) => (category === 'All categories' || item.category === category) && `${item.id} ${item.name}`.toLowerCase().includes(search.toLowerCase()))
  return <>
    <TechnicianHeading title="Assessment Inbox" description="Items from the collection team, waiting for your check." action={<Button size="lg" icon={<ScanLine />} onClick={onScan}>Scan item QR</Button>} />
    <div className="tech-stats">
      <StatCard icon={<ClipboardList />} value="12" label="Awaiting assessment" trend="3 added today" tone="amber" />
      <StatCard icon={<Wrench />} value="4" label="In repair" trend="2 due this week" tone="teal" />
      <StatCard icon={<CheckCircle2 />} value="7" label="Assessed today" trend="+2 vs yesterday" tone="green" />
    </div>
    <Card className="tech-inbox-table">
      <div className="tech-table-head"><div><h3>Items to assess</h3><p>Oldest first, so nothing waits too long</p></div><div className="tech-filters"><label className="search-box"><Search /><input placeholder="Search item ID or name..." value={search} onChange={(e) => setSearch(e.target.value)} /></label><select value={category} onChange={(e) => setCategory(e.target.value)}><option>All categories</option><option>Mobile Phone</option><option>Laptop</option><option>Tablet</option><option>Charger/Cable</option><option>Computer Accessory</option></select><select><option>Awaiting assessment</option><option>All statuses</option></select></div></div>
      <div className="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th>Handed over by</th><th>Handed over at</th><th>Status</th><th /></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.id}</small></td><td>{item.category}</td><td><span className="collector-cell"><Avatar name={item.collector} small />{item.collector}</span></td><td>{item.time}</td><td><StatusBadge>{item.status}</StatusBadge></td><td><Button size="sm" onClick={() => onAssess(item)}>Assess</Button></td></tr>)}</tbody></table></div>
      <div className="pagination"><span>Showing {filtered.length} of 12 items</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div>
    </Card>
  </>
}

function TechnicianScanner({ onScanned }: { onScanned: () => void }) {
  return <>
    <TechnicianHeading title="Scan Item" description="Scan an APCycle item label to open its record." />
    <Card className="tech-scanner-card"><div className="collector-scanner"><div className="scanner-view"><ScanLine size={52} /><i /><span>Position the item QR label inside the frame</span></div><Button size="lg" full onClick={onScanned}>Simulate scan</Button><button className="link-button">Enter item ID manually</button></div><div className="scan-side-note"><ShieldCheck /><div><strong>Secure item lookup</strong><p>Only registered APCycle labels can be opened for assessment.</p></div></div></Card>
  </>
}

function ItemRecordSkeleton() {
  return <div className="record-skeleton"><div className="skeleton back" /><div className="skeleton title" /><div className="assessment-layout"><Card><div className="skeleton block" /><div className="skeleton line" /><div className="skeleton line short" /><div className="skeleton block low" /></Card><Card><div className="skeleton block" /><div className="skeleton line" /><div className="skeleton line" /><div className="skeleton block low" /></Card></div></div>
}

function RadioCards({ options, value, onChange, tone = '' }: { options: string[]; value: string; onChange: (value: string) => void; tone?: string }) {
  return <div className={`tech-radio-cards ${tone}`}>{options.map((option) => <button type="button" key={option} className={value === option ? 'active' : ''} onClick={() => onChange(option)}><i>{value === option && <Check />}</i><span>{option}</span></button>)}</div>
}

function OutcomeFollowUp({ classification, notify, setClassification }: { classification: Classification; notify: (message: string) => void; setClassification: (value: Classification) => void }) {
  const [updates, setUpdates] = useState(['Initial inspection complete, replacement battery ordered.'])
  const [newUpdate, setNewUpdate] = useState('')
  if (classification === 'Reusable') return <Card className="follow-up-panel reusable-panel"><div className="follow-up-title"><span><Building2 /></span><div><h3>Reuse allocation</h3><p>Assign this ready-to-use item to a new recipient.</p></div></div><div className="follow-up-form"><label><span>Allocate to</span><select><option>Department</option><option>Student club</option><option>Individual</option></select></label><label><span>Recipient name</span><input placeholder="e.g. School of Computing" /></label><label><span>Purpose</span><input placeholder="Teaching, event, student use..." /></label><label><span>Allocation date</span><input type="date" defaultValue="2025-11-14" /></label></div><Button onClick={() => notify('Reuse allocation saved')}>Save allocation</Button></Card>
  if (classification === 'Repairable') return <Card className="follow-up-panel repair-panel"><div className="follow-up-title"><span><Wrench /></span><div><h3>Repair tracker</h3><p>Document progress until the item is ready for reuse.</p></div></div><div className="repair-updates">{updates.map((update, index) => <div key={update}><i>{index + 1}</i><p><strong>{update}</strong><small>Technician Lim · Today, 10:{20 + index * 8}</small></p></div>)}</div><div className="add-update"><input placeholder="Add a repair progress note..." value={newUpdate} onChange={(e) => setNewUpdate(e.target.value)} /><Button variant="secondary" onClick={() => { if (newUpdate) { setUpdates([...updates, newUpdate]); setNewUpdate('') } }}>Add update</Button></div><div className="repair-actions"><Button onClick={() => { setClassification('Reusable'); notify('Repair successful, continue with allocation') }} icon={<CheckCircle2 />}>Mark repair successful</Button><Button variant="danger" onClick={() => { setClassification('Recyclable'); notify('Repair failed, item moved to Recyclable') }} icon={<RotateCcw />}>Mark repair failed</Button></div></Card>
  if (classification === 'Recyclable') return <Card className="follow-up-panel recycle-panel"><div className="follow-up-title"><span><Recycle /></span><div><h3>Add to recycling batch</h3><p>Group this item for certified recycling pickup.</p></div></div><label className="collector-field"><span>Open batch</span><select><option>BAT-2026-018 · Small electronics · 24 items</option><option>BAT-2026-021 · Mixed devices · 11 items</option><option>Create a new batch</option></select></label><div className="batch-preview"><Layers /><div><strong>BAT-2026-018</strong><span>Estimated batch weight after adding: 18.9 kg</span></div></div><Button onClick={() => notify('Item added to recycling batch BAT-2026-018')}>Confirm batch assignment</Button></Card>
  return <Card className="follow-up-panel rejected-panel"><div className="follow-up-title"><span><AlertOctagon /></span><div><h3>Not accepted details</h3><p>Record why the item cannot enter the recovery process.</p></div></div><label className="collector-field"><span>Reason</span><select><option>Hazardous or leaking battery</option><option>Not an electronic item</option><option>Item exceeds accepted size</option><option>Contaminated device</option></select></label><label className="collector-field"><span>Assessment notes</span><textarea placeholder="Document the reason and condition..." /></label><div className="nonreturn-notice"><AlertTriangle /> User will be notified that this item cannot be returned.</div></Card>
}

function AssessmentRecord({ onBack, notify }: { onBack: () => void; notify: (message: string) => void }) {
  const [condition, setCondition] = useState('Fair')
  const [functionality, setFunctionality] = useState('Not working')
  const [damages, setDamages] = useState<string[]>(['Battery'])
  const [classification, setClassification] = useState<Classification>('Repairable')
  const [saved, setSaved] = useState(false)
  const toggleDamage = (damage: string) => setDamages(damages.includes(damage) ? damages.filter((item) => item !== damage) : [...damages, damage])
  const suggested: Classification = functionality === 'Working' && ['Excellent', 'Good'].includes(condition) ? 'Reusable' : damages.includes('Water damage') || condition === 'Poor' ? 'Recyclable' : 'Repairable'
  const points = classification === 'Reusable' ? 40 : classification === 'Repairable' ? 35 : classification === 'Recyclable' ? 20 : 0
  const outcomes: { name: Classification; icon: typeof Recycle; copy: string }[] = [
    { name: 'Reusable', icon: CheckCircle2, copy: 'Ready for allocation' }, { name: 'Repairable', icon: Wrench, copy: 'Can be restored' },
    { name: 'Recyclable', icon: Recycle, copy: 'Recover materials' }, { name: 'Not Accepted', icon: AlertOctagon, copy: 'Outside policy' },
  ]
  return <>
    <button className="back-link detail-back" onClick={onBack}><ChevronLeft /> Back to inbox</button>
    <div className="record-title"><div><span className="item-icon"><Laptop /></span><div><p>APC-2026-00125</p><h2>Dell XPS 13</h2></div></div><StatusBadge>{saved ? classification : 'Under Assessment'}</StatusBadge></div>
    <div className="assessment-layout">
      <div className="record-left">
        <Card className="record-info"><div className="section-heading"><div><h3>Item information</h3><p>Submission and custody details</p></div><div className="mini-qr"><QRArt /></div></div><div className="record-info-grid">{[['Item ID', 'APC-2026-00125'], ['Category', 'Laptop'], ['Submitted by', 'Michelle Lee · TP089491'], ['Collected by', 'Ahmad · Booth A'], ['Submitted at', '12 Nov · 4:34 PM'], ['Handed over', '12 Nov · 4:42 PM']].map(([label, value]) => <div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div></Card>
        <Card className="record-timeline"><div className="section-heading"><div><h3>Item history</h3><p>Complete chain of custody</p></div></div><div className="timeline">{['Registered by Collector Ahmad', 'User acknowledged non-returnable policy', 'Handed over to Technician Lim', 'Assessment started'].map((event, index) => <div className={index === 3 ? 'current' : ''} key={event}><i>{index < 3 ? <Check size={14} strokeWidth={3} /> : <Wrench />}</i><span><strong>{event}</strong><small>12 Nov · {index < 2 ? '4:34' : index === 2 ? '4:42' : '4:48'} PM</small></span></div>)}</div></Card>
      </div>
      <div className="record-right">
        <Card className="assessment-form">
          <div className="assessment-form-head"><div><h3>Technical assessment</h3><p>Inspect the item and choose its recovery path.</p></div><span><ClipboardList /></span></div>
          <div className="assessment-section"><label className="weight-field"><span>Actual weight (kg)</span><div><Weight /><input type="number" step="0.1" defaultValue="1.3" /></div></label></div>
          <div className="assessment-section"><h4>Physical condition</h4><RadioCards options={['Excellent', 'Good', 'Fair', 'Poor']} value={condition} onChange={setCondition} /></div>
          <div className="assessment-section"><h4>Functionality</h4><RadioCards options={['Working', 'Partially working', 'Not working']} value={functionality} onChange={setFunctionality} /></div>
          <div className="assessment-section"><h4>Damage checklist</h4><div className="damage-grid">{['Screen', 'Battery', 'Body/Casing', 'Ports', 'Water damage', 'Missing parts'].map((damage) => <label className={`${damages.includes(damage) ? 'checked' : ''} ${damage === 'Battery' && damages.includes(damage) ? 'hazard' : ''}`} key={damage}><input type="checkbox" checked={damages.includes(damage)} onChange={() => toggleDamage(damage)} /><span>{damage}</span>{damage === 'Battery' && damages.includes(damage) && <small><AlertTriangle /> Swollen hazard</small>}</label>)}</div><textarea className="assessment-notes" placeholder="Add inspection notes, visible damage, model details..." /></div>
          <div className={`suggestion-card suggestion-${suggested.toLowerCase()}`}><span><Sparkles /></span><div><small>Rule-based suggestion <CircleHelp /></small><strong>Suggested: {suggested}</strong><p>{suggested === 'Reusable' ? 'Working item in good physical condition.' : suggested === 'Repairable' ? 'Not working with a repairable battery issue.' : 'Poor condition or damage makes material recovery the safest path.'}</p></div></div>
          <div className="assessment-section classification-section"><h4>Final classification</h4><div className="outcome-cards">{outcomes.map(({ name, icon: Icon, copy }) => <button type="button" className={`${name.toLowerCase().replace(' ', '-')} ${classification === name ? 'active' : ''}`} key={name} onClick={() => { setClassification(name); setSaved(false) }}><span><Icon /></span><strong>{name}</strong><small>{copy}</small><i>{classification === name && <Check />}</i></button>)}</div>{classification !== suggested && <p className="diff-note"><CircleHelp /> Differs from the rule-based suggestion. Add a note to document your decision.</p>}</div>
          <div className="points-preview"><Coins /><div><span>Points preview</span><strong>User will earn {points} pts</strong></div></div>
          <Button size="lg" full onClick={() => { setSaved(true); notify(`Assessment saved as ${classification}`) }}>Save assessment</Button>
        </Card>
        {saved && <OutcomeFollowUp classification={classification} setClassification={(next) => { setClassification(next); setSaved(true) }} notify={notify} />}
      </div>
    </div>
  </>
}

function RepairsBoard({ onOpen }: { onOpen: () => void }) {
  const columns = [
    { title: 'In Repair', status: '4 items', items: [['APC-00125', 'Dell XPS 13', 'Battery replacement', '3 days'], ['APC-00108', 'iPhone 11', 'Screen replacement', '5 days'], ['APC-00092', 'ASUS laptop', 'Power circuit', '7 days']] },
    { title: 'Repaired', status: '6 this month', items: [['APC-00088', 'Samsung tablet', 'Quality check passed', '1 day'], ['APC-00076', 'HP Elitebook', 'SSD replaced', '2 days']] },
    { title: 'Failed', status: '2 this month', items: [['APC-00061', 'Acer monitor', 'Panel unavailable', '9 days'], ['APC-00055', 'Power bank', 'Unsafe cell damage', '4 days']] },
  ]
  return <>
    <TechnicianHeading title="Repairs" description="Keep track of repairs and get fixed items ready for a new owner." action={<Button variant="secondary" icon={<ClipboardList />}>Export repair log</Button>} />
    <div className="repair-board">{columns.map((column) => <div className={`repair-column ${column.title.toLowerCase().replace(' ', '-')}`} key={column.title}><div className="repair-column-head"><span><i />{column.title}</span><small>{column.status}</small></div><div>{column.items.map(([id, name, note, days]) => <Card className="repair-item" key={id}><div><ItemIcon category={name.includes('laptop') || name.includes('XPS') || name.includes('Elite') ? 'Laptop' : name.includes('tablet') ? 'Tablet' : 'Mobile phone'} /><button className="icon-button" onClick={onOpen}><ChevronRight /></button></div><small>{id}</small><h3>{name}</h3><p>{note}</p><span><Clock /> {days} in repair</span></Card>)}</div></div>)}</div>
  </>
}

function RecyclingBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState('BAT-2026-018')
  const [items, setItems] = useState([
    ['APC-2026-00094', 'Damaged keyboard', '0.8 kg'], ['APC-2026-00089', 'Cracked tablet', '0.5 kg'], ['APC-2026-00072', 'Old router', '0.4 kg'],
  ])
  const batches = [['BAT-2026-018', 'Small electronics', '24 items', '17.6 kg'], ['BAT-2026-021', 'Mixed devices', '11 items', '26.3 kg'], ['BAT-2026-024', 'Batteries', '38 items', '9.2 kg']]
  return <>
    <TechnicianHeading title="Recycling Batches" description="Organise recyclable items for certified partner collection." action={<Button icon={<Plus />}>Create batch</Button>} />
    <div className="batches-layout">
      <div className="batch-list"><div className="batch-list-label"><span>Open batches</span><b>3</b></div>{batches.map(([id, name, count, weight]) => <Card className={selected === id ? 'active' : ''} key={id}><button onClick={() => setSelected(id)}><span className="batch-icon"><Layers /></span><div><small>{id}</small><strong>{name}</strong><p><span>{count}</span><span><Weight /> {weight}</span></p></div><StatusBadge>Open</StatusBadge><ChevronRight /></button></Card>)}</div>
      <Card className="batch-detail"><div className="batch-detail-head"><div><small>{selected}</small><h3>{batches.find((batch) => batch[0] === selected)?.[1]}</h3><p>Created by Technician Lim · 10 Nov 2025</p></div><StatusBadge>Open</StatusBadge></div><div className="batch-metrics"><div><PackageCheck /><span><strong>{items.length + 21}</strong><small>Items</small></span></div><div><Weight /><span><strong>17.6 kg</strong><small>Total weight</small></span></div></div><div className="batch-items-head"><div><h4>Items in this batch</h4><p>Add or remove items before closing the batch.</p></div><Button size="sm" icon={<Plus />} onClick={() => { setItems([...items, [`APC-2026-${String(130 + items.length).padStart(5, '0')}`, 'New recyclable item', '0.6 kg']]); notify('Recyclable item added to batch') }}>Add item</Button></div><div className="batch-items">{items.map(([id, name, weight]) => <div key={id}><ItemIcon category="Computer Accessory" /><p><strong>{name}</strong><small>{id}</small></p><span>{weight}</span><button className="icon-button" onClick={() => setItems(items.filter((item) => item[0] !== id))}><Trash2 /></button></div>)}</div><div className="batch-footer"><span>Showing {items.length} of {items.length + 21} items</span><Button variant="secondary">View all items</Button></div></Card>
    </div>
  </>
}

function TechnicianApp({ onSignOut }: { onSignOut: () => void }) {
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

type AdminPage = 'Dashboard' | 'Environmental Impact' | 'Users & Staff' | 'Booths' | 'Recycling Batches' | 'Rewards' | 'Reports'

const monthlyData = [
  { month: 'Jan', collected: 72, recycled: 38, reused: 18, weight: 36 }, { month: 'Feb', collected: 81, recycled: 44, reused: 21, weight: 41 },
  { month: 'Mar', collected: 94, recycled: 51, reused: 25, weight: 47 }, { month: 'Apr', collected: 89, recycled: 48, reused: 24, weight: 45 },
  { month: 'May', collected: 105, recycled: 58, reused: 28, weight: 53 }, { month: 'Jun', collected: 112, recycled: 64, reused: 31, weight: 56 },
  { month: 'Jul', collected: 98, recycled: 57, reused: 26, weight: 49 }, { month: 'Aug', collected: 118, recycled: 69, reused: 33, weight: 59 },
  { month: 'Sep', collected: 126, recycled: 73, reused: 35, weight: 63 }, { month: 'Oct', collected: 132, recycled: 78, reused: 37, weight: 66 },
  { month: 'Nov', collected: 141, recycled: 83, reused: 40, weight: 71 }, { month: 'Dec', collected: 116, recycled: 72, reused: 32, weight: 58 },
]
const categoryData = [{ name: 'Phones', value: 318 }, { name: 'Laptops', value: 246 }, { name: 'Batteries', value: 231 }, { name: 'Cables', value: 205 }, { name: 'Accessories', value: 167 }, { name: 'Tablets', value: 117 }]
const outcomeData = [{ name: 'Reusable', value: 28 }, { name: 'Repaired', value: 13 }, { name: 'Recycled', value: 52 }, { name: 'Not Accepted', value: 7 }]
const boothData = [{ name: 'Block E', value: 392 }, { name: 'Atrium', value: 318 }, { name: 'Library', value: 264 }, { name: 'Tech Centre', value: 190 }, { name: 'Residence', value: 120 }]
const CHART_COLORS = ['#2563EB', '#0EA5E9', '#93C5FD', '#DC2626']

function AdminHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="admin-heading"><div><h2>{title}</h2><p>{description}</p></div>{action}</div>
}

function ChartCard({ title, subtitle, children, className = '' }: { title: string; subtitle: string; children: ReactNode; className?: string }) {
  return <Card className={`admin-chart ${className}`}><div className="admin-card-head"><div><h3>{title}</h3><p>{subtitle}</p></div><button className="icon-button"><Download /></button></div><div className="chart-body">{children}</div></Card>
}

function AdminDashboard({ notify }: { notify: (message: string) => void }) {
  const [range, setRange] = useState('This year')
  const kpis = [
    ['1,284', 'Total Items', '+12.4%', PackageCheck, 'green'], ['642 kg', 'Total Weight', '+8.2%', Weight, 'teal'],
    ['28%', 'Reuse Rate', '+3.1%', CheckCircle2, 'blue'], ['61%', 'Repair Success', '+5.6%', Wrench, 'amber'],
    ['58%', 'Recycling Rate', '+2.8%', Recycle, 'teal'], ['436', 'Active Users', '+9.4%', Users, 'green'],
  ] as const
  return <>
    <AdminHeading title="Analytics Dashboard" description="How APCycle is doing across campus this period." action={<div className="admin-heading-actions"><select value={range} onChange={(e) => setRange(e.target.value)}><option>This month</option><option>Last 3 months</option><option>This year</option><option>Custom</option></select><Button variant="secondary" icon={<FileDown />} onClick={() => notify('Dashboard export prepared')}>Export</Button></div>} />
    <div className="admin-kpis">{kpis.map(([value, label, trend, Icon, tone]) => <StatCard key={label} icon={<Icon />} value={value} label={label} trend={`↑ ${trend} vs previous period`} tone={tone} />)}</div>
    <div className="admin-charts-grid">
      <ChartCard title="Items by category" subtitle="Total quantity collected"><ResponsiveContainer width="100%" height="100%"><BarChart data={categoryData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="name" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="value" fill="var(--primary)" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Recovery outcomes" subtitle="Percentage of assessed items"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={outcomeData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3}>{outcomeData.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index]} />)}</Pie><Tooltip /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Monthly recovery trend" subtitle="Collected, recycled, and reused items" className="wide"><ResponsiveContainer width="100%" height="100%"><LineChart data={monthlyData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 12 }} axisLine={false} /><YAxis tick={{ fontSize: 12 }} axisLine={false} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /><Line type="monotone" dataKey="collected" stroke="var(--info)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="recycled" stroke="var(--accent)" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="reused" stroke="var(--primary)" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Top collection booths" subtitle="Items received this year"><ResponsiveContainer width="100%" height="100%"><BarChart data={boothData} layout="vertical"><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" /><XAxis type="number" tick={{ fontSize: 12 }} axisLine={false} /><YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={65} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="value" fill="var(--accent)" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></ChartCard>
    </div>
    <div className="admin-bottom-grid">
      <Card className="activity-feed"><div className="admin-card-head"><div><h3>Recent activity</h3><p>Latest updates across the system</p></div><Button size="sm" variant="ghost">View all</Button></div>{[
        ['Batch RB-2026-011 scheduled for pickup', 'Admin Sarah · 8 min ago', Layers],
        ['Technician Lim assessed APC-2026-00125', 'Classified Repairable · 21 min ago', Wrench],
        ['4 items registered at Booth A', 'Collector Ahmad · 34 min ago', PackageCheck],
        ['Reward redemption approved', 'Michelle Lee · 1 hour ago', Gift],
      ].map(([title, detail, icon]) => { const Icon = icon as typeof Bell; return <div key={String(title)}><span><Icon /></span><p><strong>{String(title)}</strong><small>{String(detail)}</small></p></div> })}</Card>
      <Card className="awaiting-table"><div className="admin-card-head"><div><h3>Items awaiting action</h3><p>These need someone to take a look</p></div><StatusBadge>12 Open</StatusBadge></div>{[['Awaiting assessment', '12', 'Oldest: 18h'], ['Overdue repairs', '3', 'Oldest: 9d'], ['Unassigned recyclables', '8', '14.2 kg'], ['Pending redemptions', '6', '2 high priority']].map(([label, count, detail]) => <div key={label}><span><strong>{label}</strong><small>{detail}</small></span><b>{count}</b><ChevronRight /></div>)}</Card>
    </div>
  </>
}

function EnvironmentalImpact() {
  const breakdown = categoryData.map((item, index) => ({ category: item.name, items: item.value, weight: [64, 218, 91, 52, 98, 119][index], co2: [168, 382, 74, 39, 86, 142][index] }))
  return <>
    <AdminHeading title="Environmental Impact" description="The real difference campus recycling is making." action={<Button variant="secondary" icon={<FileDown />}>Download impact report</Button>} />
    <div className="impact-hero-grid">
      <Card className="impact-hero primary"><span><Leaf /></span><p>CO₂ emissions avoided</p><h2>891 kg</h2><small>↑ 14.2% from last year</small></Card>
      <Card className="impact-hero"><span><Recycle /></span><p>Diverted from landfill</p><h2>642 kg</h2><small>Across 1,284 items</small></Card>
      <Card className="impact-hero"><span><AlertTriangle /></span><p>Hazardous batteries handled</p><h2>186</h2><small>Safely isolated and processed</small></Card>
      <Card className="tree-equivalent"><div><span><TreePine /></span><span><TreePine /></span><span><TreePine /></span></div><p>Equivalent climate impact</p><h2>41 trees</h2><small>Planted and grown for one year</small></Card>
    </div>
    <div className="impact-charts">
      <ChartCard title="Monthly impact trend" subtitle="Weight diverted and CO₂ saved in kilograms"><ResponsiveContainer width="100%" height="100%"><AreaChart data={monthlyData}><defs><linearGradient id="impactFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} /><stop offset="95%" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /><Area type="monotone" dataKey="weight" stroke="var(--primary)" fill="url(#impactFill)" /><Line type="monotone" dataKey="recycled" stroke="var(--accent)" /></AreaChart></ResponsiveContainer></ChartCard>
      <ChartCard title="Outcomes by impact" subtitle="Distribution of recovery paths"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={outcomeData} dataKey="value" innerRadius={52} outerRadius={78}>{outcomeData.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index]} />)}</Pie><Tooltip /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></ChartCard>
    </div>
    <Card className="impact-breakdown"><div className="admin-card-head"><div><h3>Impact by category</h3><p>Collection volume and estimated emissions avoided</p></div></div><div className="table-wrap"><table><thead><tr><th>Category</th><th>Items</th><th>Total weight</th><th>CO₂ saved</th><th>Share of impact</th></tr></thead><tbody>{breakdown.map((row) => <tr key={row.category}><td><strong>{row.category}</strong></td><td>{row.items}</td><td>{row.weight} kg</td><td>{row.co2} kg</td><td><div className="impact-share"><ProgressBar value={Math.round(row.co2 / 4)} /><span>{Math.round(row.co2 / 8.91)}%</span></div></td></tr>)}</tbody></table></div></Card>
  </>
}

const adminUsers = [
  { name: 'Michelle Lee', id: 'TP089491', email: 'michelle.lee@mail.apu.edu.my', role: 'Student', status: 'Active', points: '1,240', joined: '12 Mar 2025' },
  { name: 'Jason Wong', id: 'TP081205', email: 'jason.wong@mail.apu.edu.my', role: 'Student', status: 'Active', points: '1,590', joined: '02 Feb 2025' },
  { name: 'Ahmad Rahman', id: 'ST00582', email: 'ahmad.rahman@apu.edu.my', role: 'Collector', status: 'Active', points: '—', joined: '18 Jan 2025' },
  { name: 'Lim Wei Jian', id: 'ST00314', email: 'lim.wj@apu.edu.my', role: 'Technician', status: 'Active', points: '—', joined: '10 Jan 2025' },
  { name: 'Sarah Tan', id: 'ST00102', email: 'sarah.tan@apu.edu.my', role: 'Admin', status: 'Inactive', points: '—', joined: '05 Jan 2025' },
]

function AccountModal({ open, onClose, edit, notify }: { open: boolean; onClose: () => void; edit?: typeof adminUsers[number] | null; notify: (message: string) => void }) {
  return <Modal open={open} title={edit ? 'Edit account' : 'Create account'} onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => { notify(edit ? 'Account updated' : 'Account created'); onClose() }}>{edit ? 'Save changes' : 'Create account'}</Button></>}>
    <div className="admin-modal-form"><Field label="Full name" defaultValue={edit?.name || ''} placeholder="Enter full name" /><Field label="APU ID" defaultValue={edit?.id || ''} placeholder="e.g. TP089491" /><div className="full"><Field label="APU email" type="email" defaultValue={edit?.email || ''} placeholder="name@apu.edu.my" /></div><label><span>Role</span><select defaultValue={edit?.role || 'Student'}><option>Student</option><option>Staff</option><option>Collector</option><option>Technician</option><option>Admin</option></select></label><label><span>Status</span><select defaultValue={edit?.status || 'Active'}><option>Active</option><option>Inactive</option></select></label></div>
  </Modal>
}

function UsersStaff({ notify }: { notify: (message: string) => void }) {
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

function BoothModal({ open, onClose, edit, notify }: { open: boolean; onClose: () => void; edit?: string; notify: (message: string) => void }) {
  return <Modal open={open} title={edit ? 'Edit booth' : 'Add booth'} onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => { notify(edit ? 'Booth details updated' : 'New booth added'); onClose() }}>Save booth</Button></>}>
    <div className="booth-form"><Field label="Booth name" defaultValue={edit || ''} placeholder="e.g. Booth D – Tech Centre" /><Field label="Location" defaultValue={edit ? 'APU Main Campus, Ground Floor' : ''} placeholder="Building and floor" /><div><Field label="Opening time" type="time" defaultValue="10:00" /><Field label="Closing time" type="time" defaultValue="17:00" /></div><label><span>Operating days</span><select><option>Monday – Friday</option><option>Monday, Wednesday, Friday</option><option>Custom schedule</option></select></label></div>
  </Modal>
}

function BoothsAdmin({ notify }: { notify: (message: string) => void }) {
  const [modal, setModal] = useState(false)
  const [edit, setEdit] = useState('')
  const [active, setActive] = useState([true, true, true, false])
  const booths = [['Booth A – Block E', 'Ground Floor, Block E', 'Mon–Fri · 10:00–17:00', '3'], ['Booth B – Atrium', 'Main Atrium, Level 1', 'Tue & Thu · 11:00–16:00', '0'], ['Booth C – Library', 'Library entrance, Level 3', 'Wed · 12:00–18:00', '1'], ['Booth D – Tech Centre', 'Innovation Lab, Level 2', 'Mon & Fri · 09:00–15:00', '0']]
  return <>
    <AdminHeading title="Booths" description="Configure collection locations, schedules, and QR access." action={<Button icon={<Plus />} onClick={() => { setEdit(''); setModal(true) }}>Add booth</Button>} />
    <div className="booth-admin-grid">{booths.map(([name, location, hours, queue], index) => <Card className={`booth-admin-card ${active[index] ? '' : 'inactive'}`} key={name}><div className="booth-card-top"><span><MapPin /></span><div><h3>{name}</h3><p>{location}</p></div><button className={`toggle ${active[index] ? 'active' : ''}`} onClick={() => setActive(active.map((value, i) => i === index ? !value : value))}><i /></button></div><div className="booth-meta"><span><Clock />{hours}</span><span><Users /> <strong>{queue}</strong> in queue</span></div><div className="booth-qr-preview"><div><QRArt /></div><p><strong>Booth QR code</strong><small>Scan to join this booth’s live queue</small></p></div><div className="booth-card-actions"><Button variant="secondary" size="sm" icon={<QrCode />} onClick={() => notify(`Print preview opened for ${name}`)}>View / Print QR</Button><Button variant="ghost" size="sm" icon={<Edit3 />} onClick={() => { setEdit(name); setModal(true) }}>Edit</Button></div></Card>)}</div>
    <BoothModal open={modal} onClose={() => setModal(false)} edit={edit} notify={notify} />
  </>
}

const adminBatches = [
  { code: 'RB-2026-011', status: 'Open', count: 24, weight: '17.6 kg', pickup: 'Not scheduled', recycler: '—' },
  { code: 'RB-2026-010', status: 'Scheduled', count: 38, weight: '29.4 kg', pickup: '18 Nov 2025', recycler: 'GreenTech Recycling' },
  { code: 'RB-2026-009', status: 'Picked Up', count: 51, weight: '42.8 kg', pickup: '10 Nov 2025', recycler: 'EcoCycle Malaysia' },
  { code: 'RB-2026-008', status: 'Completed', count: 46, weight: '38.1 kg', pickup: '28 Oct 2025', recycler: 'GreenTech Recycling' },
]

function AdminBatchDetail({ batch, onBack, notify }: { batch: typeof adminBatches[number]; onBack: () => void; notify: (message: string) => void }) {
  const stepMap: Record<string, number> = { Open: 0, Scheduled: 1, 'Picked Up': 2, Completed: 3 }
  const [step, setStep] = useState(stepMap[batch.status])
  const [file, setFile] = useState('')
  const steps = ['Open', 'Scheduled', 'Picked Up', 'Completed']
  return <>
    <button className="back-link detail-back" onClick={onBack}><ChevronLeft /> Back to batches</button>
    <div className="batch-admin-title"><div><p>{batch.code}</p><h2>Mixed electronics recycling batch</h2></div><StatusBadge>{steps[step]}</StatusBadge></div>
    <Card className="admin-stepper">{steps.map((label, index) => <div className={index <= step ? 'active' : ''} key={label}><span>{index < step ? <Check /> : index + 1}</span><strong>{label}</strong>{index < steps.length - 1 && <i />}</div>)}</Card>
    <div className="batch-admin-layout"><div>
      <Card className="batch-admin-items"><div className="admin-card-head"><div><h3>Batch items</h3><p>{batch.count} verified recyclable items · estimated {batch.weight}</p></div><Button size="sm" icon={<Plus />}>Add items</Button></div><div className="table-wrap"><table><thead><tr><th>Item ID</th><th>Category</th><th>Weight</th><th>Assessed by</th><th /></tr></thead><tbody>{[['APC-2026-00094', 'Computer Accessory', '0.8 kg'], ['APC-2026-00089', 'Tablet', '0.5 kg'], ['APC-2026-00072', 'Networking device', '0.4 kg'], ['APC-2026-00068', 'Mobile Phone', '0.2 kg']].map(([id, category, weight]) => <tr key={id}><td><strong>{id}</strong></td><td>{category}</td><td>{weight}</td><td>Technician Lim</td><td><button className="icon-button"><Trash2 /></button></td></tr>)}</tbody></table></div></Card>
      <Card className="batch-activity"><div className="admin-card-head"><div><h3>Activity timeline</h3><p>Complete batch audit trail</p></div></div><div className="timeline">{['Batch created by Admin Sarah', '24 recyclable items added', ...(step >= 1 ? ['Pickup scheduled with GreenTech Recycling'] : []), ...(step >= 2 ? ['Pickup confirmed by Ahmad'] : []), ...(step >= 3 ? ['Proof of recycling recorded'] : [])].map((event, index, arr) => <div className={index === arr.length - 1 ? 'current' : ''} key={event}><i>{index === arr.length - 1 ? <Layers /> : <Check size={14} strokeWidth={3} />}</i><span><strong>{event}</strong><small>{index === 0 ? '10 Nov · 9:14 AM' : `${11 + index} Nov · 2:30 PM`}</small></span></div>)}</div></Card>
    </div><Card className="batch-action-panel">
      {step === 0 && <><div className="panel-title"><span><CalendarDays /></span><div><h3>Schedule pickup</h3><p>Assign an approved recycling partner.</p></div></div><label className="collector-field"><span>Recycler name</span><select><option>GreenTech Recycling</option><option>EcoCycle Malaysia</option></select></label><Field label="Contact person" defaultValue="Nadia Hassan · +60 12-345 6789" /><Field label="Pickup date & time" type="datetime-local" defaultValue="2025-11-18T10:30" /><Button full onClick={() => { setStep(1); notify('Pickup scheduled') }}>Schedule pickup</Button></>}
      {step === 1 && <><div className="panel-title"><span><PackageCheck /></span><div><h3>Confirm pickup</h3><p>Record the physical handover.</p></div></div><Field label="Actual total weight (kg)" type="number" defaultValue="17.8" /><Field label="Handover person" defaultValue="Ahmad Rahman" /><label className="collector-field"><span>Handover notes</span><textarea placeholder="Vehicle, seal, or collection notes..." /></label><Button full onClick={() => { setStep(2); notify('Pickup confirmed') }}>Confirm pickup</Button></>}
      {step >= 2 && <><div className="panel-title"><span><FileText /></span><div><h3>{step === 3 ? 'Recycling proof' : 'Record outcome'}</h3><p>Attach evidence from the recycling partner.</p></div></div><label className="collector-field"><span>Outcome notes</span><textarea defaultValue={step === 3 ? 'All materials processed in accordance with certified recycling standards.' : ''} placeholder="Processing outcome and recovered materials..." /></label><label className="file-upload"><input type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0]?.name || 'proof-of-recycling.pdf')} /><Upload /><strong>Drop PDF or image here</strong><span>or click to browse · Max 10 MB</span></label>{file && <div className="file-preview"><FileText /><p><strong>{file}</strong><small>1.8 MB · Ready to upload</small></p><button className="icon-button" onClick={() => setFile('')}><X /></button></div>}{step === 2 && <Button full disabled={!file} onClick={() => { setStep(3); notify('Batch completed with recycling proof') }}>Complete batch</Button>}</>}
    </Card></div>
  </>
}

function AdminBatches({ notify }: { notify: (message: string) => void }) {
  const [selected, setSelected] = useState<typeof adminBatches[number] | null>(null)
  const [create, setCreate] = useState(false)
  if (selected) return <AdminBatchDetail batch={selected} onBack={() => setSelected(null)} notify={notify} />
  return <>
    <AdminHeading title="Recycling Batches" description="Track recyclable inventory through certified partner collection." action={<Button icon={<Plus />} onClick={() => setCreate(true)}>Create batch</Button>} />
    <Card className="admin-data-card"><div className="admin-data-toolbar"><label className="search-box"><Search /><input placeholder="Search batch code or recycler..." /></label><select><option>All statuses</option><option>Open</option><option>Scheduled</option><option>Picked Up</option><option>Completed</option></select><select><option>All recyclers</option><option>GreenTech Recycling</option><option>EcoCycle Malaysia</option></select></div><div className="table-wrap"><table><thead><tr><th>Batch code</th><th>Status</th><th>Items</th><th>Est. weight</th><th>Scheduled pickup</th><th>Recycler</th><th /></tr></thead><tbody>{adminBatches.map((batch) => <tr key={batch.code}><td><strong>{batch.code}</strong></td><td><StatusBadge>{batch.status}</StatusBadge></td><td>{batch.count}</td><td>{batch.weight}</td><td>{batch.pickup}</td><td>{batch.recycler}</td><td><Button size="sm" variant="ghost" onClick={() => setSelected(batch)}>View details <ChevronRight /></Button></td></tr>)}</tbody></table></div></Card>
    <Modal open={create} title="Create recycling batch" onClose={() => setCreate(false)} actions={<><Button variant="secondary" onClick={() => setCreate(false)}>Cancel</Button><Button onClick={() => { notify('Batch RB-2026-012 created'); setCreate(false) }}>Create batch</Button></>}><div className="admin-modal-form"><div className="full"><Field label="Batch name" placeholder="e.g. November small electronics" /></div><label><span>Material group</span><select><option>Mixed electronics</option><option>Batteries</option><option>Small accessories</option></select></label><Field label="Target pickup date" type="date" /></div></Modal>
  </>
}

function RewardsAdmin({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState('Point Rules')
  const [confirmReset, setConfirmReset] = useState(false)
  const rules = [['Reusable', '30'], ['Repairable', '20'], ['Recyclable', '10'], ['Not Accepted', '0'], ['Per kg bonus', '5']]
  return <>
    <AdminHeading title="Rewards Management" description="Configure incentives, tiers, catalogue stock, and approvals." />
    <Tabs tabs={['Point Rules', 'Tiers & Badges', 'Rewards Catalogue', 'Redemptions', 'Leaderboard']} active={tab} onChange={setTab} />
    {tab === 'Point Rules' && <Card className="reward-admin-table"><div className="admin-card-head"><div><h3>Points configuration</h3><p>Changes apply to future assessments only.</p></div><Button onClick={() => notify('Point rules saved')}>Save changes</Button></div>{rules.map(([name, points]) => <div key={name}><span className={`outcome-dot ${name.toLowerCase().replaceAll(' ', '-')}`} /><p><strong>{name}</strong><small>{name === 'Per kg bonus' ? 'Additional points per kilogram' : `Base points for ${name.toLowerCase()} items`}</small></p><label><input type="number" defaultValue={points} /><span>points</span></label></div>)}</Card>}
    {tab === 'Tiers & Badges' && <div className="tier-admin-grid">{[['Bronze', '0', Award], ['Silver', '750', Medal], ['Gold', '1,500', Trophy], ['Champion', '3,000', Crown]].map(([tier, points, icon]) => { const Icon = icon as typeof Award; return <Card key={String(tier)}><span className={String(tier).toLowerCase()}><Icon /></span><h3>{String(tier)}</h3><p>Minimum points</p><strong>{String(points)}</strong><Button size="sm" variant="secondary" icon={<Edit3 />}>Edit tier</Button></Card> })}</div>}
    {tab === 'Rewards Catalogue' && <Card className="admin-data-card"><div className="admin-card-head"><div><h3>Catalogue inventory</h3><p>4 active rewards</p></div><Button size="sm" icon={<Plus />}>Add reward</Button></div><div className="table-wrap"><table><thead><tr><th>Reward</th><th>Cost</th><th>Stock</th><th>Redeemed</th><th>Status</th><th>Actions</th></tr></thead><tbody>{[['APU Eco Tumbler', '500', '18', '42'], ['Recycled Cotton Tote', '350', '24', '31'], ['RM10 Cafeteria Voucher', '800', '8', '56'], ['Bamboo Tech Organizer', '1,500', '5', '12']].map((row) => <tr key={row[0]}><td><strong>{row[0]}</strong></td><td>{row[1]} pts</td><td>{row[2]}</td><td>{row[3]}</td><td><StatusBadge>Active</StatusBadge></td><td><div className="row-actions"><button><Edit3 /> Edit</button><button><ToggleRight /> Stock</button></div></td></tr>)}</tbody></table></div></Card>}
    {tab === 'Redemptions' && <Card className="redemption-queue">{[['Michelle Lee', 'APU Eco Tumbler', '500', 'Pending'], ['Jason Wong', 'Cafeteria Voucher', '800', 'Approved'], ['Nur Aina', 'Cotton Tote', '350', 'Approved']].map(([name, reward, points, status]) => <div key={name}><Avatar name={name} /><p><strong>{name}</strong><span>{reward} · {points} points</span><small>Requested 12 Nov 2025</small></p><StatusBadge>{status}</StatusBadge><div>{status === 'Pending' ? <><Button size="sm" onClick={() => notify('Redemption approved')}>Approve</Button><Button size="sm" variant="danger" onClick={() => notify('Redemption rejected')}>Reject</Button></> : <Button size="sm" variant="secondary" onClick={() => notify('Redemption marked fulfilled')}>Mark Fulfilled</Button>}</div></div>)}</Card>}
    {tab === 'Leaderboard' && <><div className="admin-leaderboard-head"><div><h3>Current monthly standings</h3><p>November 2025 · Resets in 18 days</p></div><Button variant="danger" onClick={() => setConfirmReset(true)}>Reset monthly leaderboard</Button></div><Card className="rank-table">{[['1', 'Daniel Tan', 'Champion', '2,680', '18.2'], ['2', 'Nur Aina', 'Gold', '2,320', '15.8'], ['3', 'Chloe Ong', 'Gold', '2,150', '14.3'], ['12', 'Michelle Lee', 'Silver', '1,240', '8.6']].map(([rank, name, tier, points, kg]) => <div key={name}><strong>#{rank}</strong><span><Avatar name={name} small /><b>{name}</b></span><span className={`tier-label ${tier.toLowerCase()}`}>{tier === 'Gold' && <Crown size={12} />}{tier}</span><b>{points}</b><span className="rank-recycled"><Leaf size={14} />{kg} kg</span></div>)}</Card></>}
    <Modal open={confirmReset} title="Reset monthly leaderboard?" onClose={() => setConfirmReset(false)} actions={<><Button variant="secondary" onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="danger" onClick={() => { notify('Monthly leaderboard reset'); setConfirmReset(false) }}>Reset leaderboard</Button></>}><div className="deactivate-copy"><AlertTriangle /><p>This archives the current standings and starts all monthly scores at zero. Lifetime points will not be affected.</p></div></Modal>
  </>
}

function ReportsAdmin({ notify }: { notify: (message: string) => void }) {
  const [generated, setGenerated] = useState(true)
  const [type, setType] = useState('Collection summary')
  return <>
    <AdminHeading title="Reports" description="Build, preview, and export operational reports." />
    <Card className="report-builder"><div className="admin-card-head"><div><h3>Report builder</h3><p>Choose parameters to generate a live preview.</p></div></div><div className="report-fields"><label><span>Report type</span><select value={type} onChange={(e) => setType(e.target.value)}><option>Collection summary</option><option>Outcome summary</option><option>Environmental impact</option><option>User participation</option><option>Batch report</option></select></label><label><span>Date range</span><select><option>This year</option><option>Last 3 months</option><option>This month</option><option>Custom range</option></select></label><label><span>Category</span><select><option>All categories</option><option>Mobile Phones</option><option>Laptops</option><option>Batteries</option></select></label><Button icon={<BarChart3 />} onClick={() => { setGenerated(true); notify(`${type} generated`) }}>Generate report</Button></div></Card>
    {generated && <Card className="report-preview"><div className="report-preview-head"><div><span>Preview</span><h3>{type}</h3><p>1 Jan – 31 Dec 2025 · All categories</p></div><div><Button variant="secondary" icon={<FileText />} onClick={() => notify('PDF export prepared')}>Export PDF</Button><Button variant="secondary" icon={<FileSpreadsheet />} onClick={() => notify('CSV export prepared')}>Export CSV</Button></div></div><div className="report-summary"><div><span>Total items</span><strong>1,284</strong><small>↑ 12.4%</small></div><div><span>Total weight</span><strong>642 kg</strong><small>↑ 8.2%</small></div><div><span>Recovery rate</span><strong>93%</strong><small>↑ 2.1%</small></div></div><div className="report-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={monthlyData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" /><XAxis dataKey="month" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="collected" fill="var(--info)" radius={[3,3,0,0]} /><Bar dataKey="recycled" fill="var(--accent)" radius={[3,3,0,0]} /></BarChart></ResponsiveContainer></div><div className="table-wrap"><table><thead><tr><th>Month</th><th>Collected</th><th>Recycled</th><th>Reused</th><th>Weight</th></tr></thead><tbody>{monthlyData.slice(8).map((row) => <tr key={row.month}><td><strong>{row.month} 2025</strong></td><td>{row.collected}</td><td>{row.recycled}</td><td>{row.reused}</td><td>{row.weight} kg</td></tr>)}</tbody></table></div></Card>}
    <Card className="recent-reports"><div className="admin-card-head"><div><h3>Recent reports</h3><p>Previously generated by administrators</p></div></div>{[['Environmental impact, Q3 2025', 'PDF · Generated by Sarah Tan · 2 Nov'], ['Batch report, October 2025', 'CSV · Generated by Admin Wong · 1 Nov'], ['User participation, Semester 2', 'PDF · Generated by Sarah Tan · 28 Oct']].map(([name, detail]) => <div key={name}><span><FileText /></span><p><strong>{name}</strong><small>{detail}</small></p><Button size="sm" variant="ghost" icon={<Download />}>Download</Button></div>)}</Card>
  </>
}

function AdminApp({ onSignOut }: { onSignOut: () => void }) {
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

function Dashboard({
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

export default function App() {
  const [view, setView] = useState<AuthView>('login')
  const [role, setRole] = useState<Role | null>(null)
  if (role === 'Campus User') return <AppProvider><CampusUserApp onSignOut={() => { setRole(null); setView('login') }} /></AppProvider>
  if (role === 'Collector') return <CollectorApp onSignOut={() => { setRole(null); setView('login') }} />
  if (role === 'Technician') return <TechnicianApp onSignOut={() => { setRole(null); setView('login') }} />
  if (role === 'Admin') return <AdminApp onSignOut={() => { setRole(null); setView('login') }} />
  if (role) return <Dashboard role={role} onSignOut={() => { setRole(null); setView('login') }} />
  return (
    <AuthLayout view={view}>
      {view === 'login' && <Login onNavigate={setView} onLogin={setRole} />}
      {view === 'register' && <Register onNavigate={setView} />}
      {view === 'register-success' && <SuccessScreen onDashboard={() => setRole('Campus User')} />}
      {['forgot', 'inbox', 'reset', 'reset-success'].includes(view) && <Recovery view={view} onNavigate={setView} />}
    </AuthLayout>
  )
}
