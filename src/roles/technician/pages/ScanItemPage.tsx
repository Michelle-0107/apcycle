import { ScanLine, ShieldCheck } from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { PageHeading } from '@/shared/components/PageHeading'

export function TechnicianScanner({ onScanned }: { onScanned: () => void }) {
  return <>
    <PageHeading variant="technician" title="Scan Item" description="Scan an APCycle item label to open its record." />
    <Card className="max-w-[760px] mx-auto p-7 max-[700px]:p-4 grid grid-cols-[minmax(330px,1fr)_210px] max-[700px]:grid-cols-1 gap-[25px] items-center"><div className="w-full max-w-[430px] mx-auto flex flex-col gap-[14px] [&_.scanner-view]:h-[295px]"><div className="scanner-view bg-[var(--solder)] !text-[#E2E8F0] [&>span]:!text-[#E2E8F0] [&>i]:bg-[var(--mint)] [&>i]:shadow-none"><ScanLine size={52} /><i /><span>Position the item QR label inside the frame</span></div><Button size="lg" full onClick={onScanned}>Simulate scan</Button><button className="link-button">Enter item ID manually</button></div><div className="p-[17px] flex items-start gap-[10px] rounded-[10px] text-[var(--primary)] bg-[var(--primary-light)] [&_svg]:flex-none"><ShieldCheck /><div><strong className="text-[14px]">Secure item lookup</strong><p className="mt-[5px] mb-0 text-[var(--muted)] text-[13px] leading-[1.5]">Only registered APCycle labels can be opened for assessment.</p></div></div></Card>
  </>
}
