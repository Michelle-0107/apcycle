import { useState } from 'react'
import { CalendarDays, ChevronRight } from 'lucide-react'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { Tabs } from '@/shared/components/Tabs'
import { PageHeading } from '@/shared/components/PageHeading'

export function CollectorHistory() {
  const [tab, setTab] = useState('Submissions')
  const records: Record<string, string[][]> = {
    Submissions: [['SUB-0481', 'Michelle Lee', '4 items', '12 Nov · 4:34 PM', 'Completed'], ['SUB-0480', 'Jason Wong', '2 items', '12 Nov · 3:52 PM', 'Completed'], ['SUB-0479', 'Nur Aina', '1 item', '12 Nov · 3:41 PM', 'Completed']],
    Handovers: [['HOV-0182', 'Technician Lim', '3 items', '12 Nov · 4:42 PM', 'Handed Over'], ['HOV-0181', 'Technician Farah', '6 items', '12 Nov · 2:20 PM', 'Handed Over'], ['HOV-0180', 'Technician Kumar', '4 items', '11 Nov · 5:02 PM', 'Handed Over']],
    Rejections: [['REJ-0072', 'Anonymous', 'Hazardous/leaking', '12 Nov · 1:18 PM', 'Rejected'], ['REJ-0071', 'Siti Nur', 'Not e-waste', '11 Nov · 3:47 PM', 'Rejected'], ['REJ-0070', 'Arjun Patel', 'Too large', '11 Nov · 11:21 AM', 'Rejected']],
  }
  return <>
    <PageHeading variant="collector" title="History" description="Review your booth activity and custody records." action={<label className="h-[42px] min-w-[175px] px-[10px] flex items-center gap-2 border border-[var(--border)] rounded-[8px] bg-[#fff] text-[var(--muted)] [&_svg]:w-[17px]"><CalendarDays /><select className="border-0 outline-0 text-[var(--text)] bg-[#fff] text-[14px] flex-1"><option>Today, 12 Nov</option><option>Last 7 days</option><option>This month</option></select></label>} />
    <Card className="overflow-hidden [&>.tabs]:px-4 [&>.tabs_button]:min-h-[50px]"><Tabs tabs={['Submissions', 'Handovers', 'Rejections']} active={tab} onChange={setTab} /><div className="table-wrap"><table><thead><tr><th>Record ID</th><th>{tab === 'Submissions' ? 'User' : tab === 'Handovers' ? 'Technician' : 'User'}</th><th>{tab === 'Rejections' ? 'Reason' : 'Items'}</th><th>Date & time</th><th>Status</th><th /></tr></thead><tbody>{records[tab].map((record) => <tr key={record[0]}><td><strong>{record[0]}</strong></td><td>{record[1]}</td><td>{record[2]}</td><td>{record[3]}</td><td><StatusBadge>{record[4]}</StatusBadge></td><td><button className="icon-button"><ChevronRight /></button></td></tr>)}</tbody></table></div><div className="pagination"><span>Showing 3 of 24 records</span><div><button className="active">1</button><button>2</button><button>3</button><button><ChevronRight /></button></div></div></Card>
  </>
}
