import { useState } from 'react'
import { ArrowRightLeft, CircleHelp, ClipboardList, LogOut, PackageCheck, Settings, User, Users } from 'lucide-react'
import { AppShell, useToast, type ShellNavItem } from '../../shared/components/AppShell'
import { type CollectorPage, type ReceiveStep, type ReceiveRow } from './types'
import { LiveQueueBoard } from './pages/LiveQueuePage'
import { IdentifyUser, ReceivingForm, SubmissionSuccess } from './pages/ReceiveItemsPage'
import { HandoverScreen } from './pages/HandoverPage'
import { CollectorHistory } from './pages/HistoryPage'

type CollectorKey = CollectorPage | 'Collector guide'
const NAV: ShellNavItem<CollectorKey>[] = [{ key: 'Live Queue', label: 'Live Queue', icon: Users }, { key: 'Receive Items', label: 'Receive Items', icon: PackageCheck }, { key: 'Handover', label: 'Handover', icon: ArrowRightLeft }, { key: 'History', label: 'History', icon: ClipboardList }]

export function CollectorApp({ onSignOut }: { onSignOut: () => void }) {
  const [page, setPage] = useState<CollectorPage>('Live Queue')
  const [receiveStep, setReceiveStep] = useState<ReceiveStep>('identify')
  const [anonymous, setAnonymous] = useState(false)
  const { toast, notify, clear } = useToast()
  const [result, setResult] = useState<{ count: number; rows: ReceiveRow[] }>({ count: 4, rows: [] })
  const navigate = (next: CollectorKey) => { if (next === 'Collector guide') return; setPage(next); if (next === 'Receive Items') setReceiveStep('identify'); window.scrollTo({ top: 0 }) }
  const startReceive = () => { setPage('Receive Items'); setReceiveStep('identify'); window.scrollTo({ top: 0 }) }
  return <AppShell<CollectorKey>
    shellClass="collector-shell" mainClass="collector-content"
    user={{ name: 'Ahmad', caption: 'Collector · Booth A' }}
    navItems={NAV} footerItems={[{ key: 'Collector guide', label: 'Collector guide', icon: CircleHelp, navigable: false }]}
    active={page} onNavigate={navigate} onSignOut={onSignOut}
    topbarActions={<span className="booth-status"><span className="live-dot" /> Booth open</span>}
    profileMenu={() => <><button><User /><span>Collector profile</span></button><button><Settings /><span>Booth settings</span></button><i /><button className="danger-text" onClick={onSignOut}><LogOut /> Sign out</button></>}
    bottomNav={{ keys: ['Live Queue', 'Receive Items', 'Handover', 'History'] }}
    toast={toast} onToastClose={clear}>
    {page === 'Live Queue' && <LiveQueueBoard onReceive={startReceive} notify={notify} />}
    {page === 'Receive Items' && receiveStep === 'identify' && <IdentifyUser notify={notify} onIdentified={(isAnonymous) => { setAnonymous(!!isAnonymous); setReceiveStep('form') }} />}
    {page === 'Receive Items' && receiveStep === 'form' && <ReceivingForm anonymous={anonymous} onBack={() => setReceiveStep('identify')} onSubmit={(count, rows) => { setResult({ count, rows }); setReceiveStep('success') }} />}
    {page === 'Receive Items' && receiveStep === 'success' && <SubmissionSuccess count={result.count} rows={result.rows} notify={notify} onNext={() => { setPage('Live Queue'); setReceiveStep('identify') }} />}
    {page === 'Handover' && <HandoverScreen notify={notify} />}
    {page === 'History' && <CollectorHistory />}
  </AppShell>
}
