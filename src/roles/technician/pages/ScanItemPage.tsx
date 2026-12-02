import { ScanLine, ShieldCheck } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { PageHeading } from '@/shared/components/PageHeading'

export function TechnicianScanner({ onScanned }: { onScanned: () => void }) {
  return <>
    <PageHeading variant="technician" title="Scan Item" description="Scan an APCycle item label to open its record." />
    <Card className="tech-scanner-card"><div className="collector-scanner max-w-[430px] mx-auto flex flex-col gap-[14px] [&_.scanner-view]:h-[295px]"><div className="scanner-view"><ScanLine size={52} /><i /><span>Position the item QR label inside the frame</span></div><Button size="lg" full onClick={onScanned}>Simulate scan</Button><button className="link-button">Enter item ID manually</button></div><div className="scan-side-note"><ShieldCheck /><div><strong>Secure item lookup</strong><p>Only registered APCycle labels can be opened for assessment.</p></div></div></Card>
  </>
}
