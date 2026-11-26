import { ScanLine, ShieldCheck } from 'lucide-react'
import { Button } from '../../../shared/components/Button'
import { Card } from '../../../shared/components/Card'
import { TechnicianHeading } from '../components/TechnicianHeading'

export function TechnicianScanner({ onScanned }: { onScanned: () => void }) {
  return <>
    <TechnicianHeading title="Scan Item" description="Scan an APCycle item label to open its record." />
    <Card className="tech-scanner-card"><div className="collector-scanner"><div className="scanner-view"><ScanLine size={52} /><i /><span>Position the item QR label inside the frame</span></div><Button size="lg" full onClick={onScanned}>Simulate scan</Button><button className="link-button">Enter item ID manually</button></div><div className="scan-side-note"><ShieldCheck /><div><strong>Secure item lookup</strong><p>Only registered APCycle labels can be opened for assessment.</p></div></div></Card>
  </>
}
