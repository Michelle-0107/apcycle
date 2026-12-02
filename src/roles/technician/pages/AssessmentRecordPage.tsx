import { useState } from 'react'
import {
  AlertTriangle,
  AlertOctagon,
  Check,
  CheckCircle2,
  ChevronLeft,
  CircleHelp,
  ClipboardList,
  Coins,
  Laptop,
  Recycle,
  Sparkles,
  Wrench,
  Weight,
} from 'lucide-react'
import { Button } from '@/shared/components/Button'
import { Card } from '@/shared/components/Card'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { QRArt } from '@/shared/components/QRCode'
import type { Classification } from '../types'
import { RadioCards } from '../components/RadioCards'
import { OutcomeFollowUp } from '../components/OutcomeFollowUp'

export function AssessmentRecord({ onBack, notify }: { onBack: () => void; notify: (message: string) => void }) {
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
  const suggestionTone =
    suggested === 'Reusable'
      ? 'text-[var(--primary)] border-[#b6daba] bg-[#f5fbf6]'
      : suggested === 'Recyclable'
        ? 'text-[var(--accent)] border-[#a9d8d2] bg-[#f1fbfa]'
        : 'text-[#2563EB] border-[#DBE3EE] bg-[#faf6ff]'

  const outcomeStyles: Record<Classification, { card: string; icon: string }> = {
    Reusable: {
      card: 'border-[var(--primary)] bg-[#f5fbf6]',
      icon: 'text-[var(--primary)] bg-[var(--primary-light)]',
    },
    Repairable: {
      card: 'border-[var(--warning)] bg-[#F1F5F9]',
      icon: 'text-[#1E6A72] bg-[#DDEEEF]',
    },
    Recyclable: {
      card: 'border-[var(--accent)] bg-[#f2fbfa]',
      icon: 'text-[var(--accent)] bg-[#def3f0]',
    },
    'Not Accepted': {
      card: 'border-[var(--danger)] bg-[#fff6f6]',
      icon: 'text-[var(--danger)] bg-[#fde7e7]',
    },
  }

  return (
    <>
      <button className="back-link mb-6" onClick={onBack}><ChevronLeft /> Back to inbox</button>
      <div className="flex items-center justify-between mb-[18px] max-[430px]:[&_.item-icon]:hidden">
        <div className="flex items-center gap-3">
          <span className="item-icon w-[39px] h-[39px] grid place-items-center rounded-[9px] text-[var(--primary)] bg-[var(--primary-light)] flex-none"><Laptop /></span>
          <div>
            <p className="text-[var(--muted)] text-[13px] m-0 mb-[3px]">APC-2026-00125</p>
            <h2 className="text-[22px] max-[700px]:text-[19px] m-0">Dell XPS 13</h2>
          </div>
        </div>
        <StatusBadge>{saved ? classification : 'Under Assessment'}</StatusBadge>
      </div>
      <div className="assessment-layout grid grid-cols-[minmax(300px,0.72fr)_minmax(540px,1.28fr)] max-[1120px]:grid-cols-1 gap-[18px] items-start">
        <div className="flex flex-col gap-4 max-[1120px]:grid max-[1120px]:grid-cols-2 max-[700px]:grid-cols-1">
          <Card className="overflow-hidden">
            <div className="section-heading"><div><h3>Item information</h3><p>Submission and custody details</p></div><div className="mini-qr w-[58px] h-[58px] p-[5px] border border-[var(--border)] rounded-[6px]"><QRArt /></div></div>
            <div className="grid grid-cols-2 border-t border-[var(--border)]">
              {[['Item ID', 'APC-2026-00125'], ['Category', 'Laptop'], ['Submitted by', 'Michelle Lee · TP089491'], ['Collected by', 'Ahmad · Booth A'], ['Submitted at', '12 Nov · 4:34 PM'], ['Handed over', '12 Nov · 4:42 PM']].map(([label, value]) => (
                <div className="min-h-[62px] py-[13px] px-[18px] flex flex-col gap-[5px] border-r border-b border-[var(--border)] [&:nth-child(2n)]:border-r-0" key={label}>
                  <small className="text-[var(--muted)] text-[13px]">{label}</small>
                  <strong className="text-[13px]">{value}</strong>
                </div>
              ))}
            </div>
          </Card>
          <Card className="record-timeline overflow-hidden pb-[14px]">
            <div className="section-heading"><div><h3>Item history</h3><p>Complete chain of custody</p></div></div>
            <div className="timeline [&>div]:grid [&>div]:relative [&>div]:before:content-[''] [&>div]:before:absolute [&>div:last-child]:before:hidden [&_i]:z-[1] [&>div>span]:flex [&>div>span]:flex-col">
              {['Registered by Collector Ahmad', 'User acknowledged non-returnable policy', 'Handed over to Technician Lim', 'Assessment started'].map((event, index) => (
                <div className={index === 3 ? 'current' : ''} key={event}>
                  <i>{index < 3 ? <Check size={14} strokeWidth={3} /> : <Wrench />}</i>
                  <span><strong>{event}</strong><small>12 Nov · {index < 2 ? '4:34' : index === 2 ? '4:42' : '4:48'} PM</small></span>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="overflow-hidden">
            <div className="py-[19px] px-[21px] max-[430px]:px-[14px] flex items-center justify-between border-b border-[var(--border)]">
              <div>
                <h3 className="text-[16px] m-0 mb-1">Technical assessment</h3>
                <p className="text-[var(--muted)] text-[13px] m-0">Inspect the item and choose its recovery path.</p>
              </div>
              <span className="w-10 h-10 grid place-items-center rounded-[9px] text-[var(--primary)] bg-[var(--primary-light)]"><ClipboardList /></span>
            </div>
            <div className="py-[17px] px-[21px] max-[430px]:px-[14px] border-b border-[var(--border)]">
              <label className="flex flex-col gap-[7px] max-w-[220px]">
                <span className="text-[#475569] text-[13px] font-semibold">Actual weight (kg)</span>
                <div className="relative">
                  <Weight className="w-[17px] absolute left-[11px] top-3 text-[var(--muted)]" />
                  <input className="w-full h-[42px] pl-9 pr-3 border border-[#CBD5E1] rounded-[8px] text-[14px]" type="number" step="0.1" defaultValue="1.3" />
                </div>
              </label>
            </div>
            <div className="py-[17px] px-[21px] max-[430px]:px-[14px] border-b border-[var(--border)]">
              <h4 className="text-[14px] m-0 mb-[11px]">Physical condition</h4>
              <RadioCards options={['Excellent', 'Good', 'Fair', 'Poor']} value={condition} onChange={setCondition} />
            </div>
            <div className="py-[17px] px-[21px] max-[430px]:px-[14px] border-b border-[var(--border)]">
              <h4 className="text-[14px] m-0 mb-[11px]">Functionality</h4>
              <RadioCards options={['Working', 'Partially working', 'Not working']} value={functionality} onChange={setFunctionality} />
            </div>
            <div className="py-[17px] px-[21px] max-[430px]:px-[14px] border-b border-[var(--border)]">
              <h4 className="text-[14px] m-0 mb-[11px]">Damage checklist</h4>
              <div className="grid grid-cols-3 max-[700px]:grid-cols-2 max-[430px]:grid-cols-1 gap-2">
                {['Screen', 'Battery', 'Body/Casing', 'Ports', 'Water damage', 'Missing parts'].map((damage) => {
                  const checked = damages.includes(damage)
                  const hazard = damage === 'Battery' && checked
                  return (
                    <label
                      className={`min-h-[43px] px-[10px] flex items-center gap-[7px] border rounded-[8px] cursor-pointer relative text-[13px] ${
                        hazard
                          ? 'border-[#DC2626] text-[#DC2626] bg-[#FBEDEB]'
                          : checked
                            ? 'border-[#9ac8a2] bg-[#f6fbf7]'
                            : 'border-[var(--border)]'
                      }`}
                      key={damage}
                    >
                      <input className="accent-[var(--primary)]" type="checkbox" checked={checked} onChange={() => toggleDamage(damage)} />
                      <span>{damage}</span>
                      {hazard && (
                        <small className="absolute right-[6px] -top-2 py-[2px] px-[5px] flex items-center gap-[2px] rounded-[99px] text-[#DC2626] bg-[#FBEDEB] text-[13px] font-bold [&_svg]:w-[9px]">
                          <AlertTriangle /> Swollen hazard
                        </small>
                      )}
                    </label>
                  )
                })}
              </div>
              <textarea className="w-full min-h-[70px] mt-[10px] p-[10px] border border-[#CBD5E1] rounded-[8px] resize-y font-[inherit] text-[13px]" placeholder="Add inspection notes, visible damage, model details..." />
            </div>
            <div className={`suggestion-card my-4 mx-[21px] max-[430px]:mx-[14px] py-[13px] px-[15px] flex items-start gap-[11px] border rounded-[10px] ${suggestionTone}`}>
              <span className="w-[34px] h-[34px] grid place-items-center rounded-[8px] bg-[#efe3fa] flex-none [&_svg]:w-[17px]"><Sparkles /></span>
              <div className="flex flex-col gap-[3px]">
                <small className="flex items-center gap-1 text-[13px] uppercase tracking-[0.6px] [&_svg]:w-[10px]">Rule-based suggestion <CircleHelp /></small>
                <strong className="text-[14px]">Suggested: {suggested}</strong>
                <p className="m-0 text-[#64748B] text-[13px]">{suggested === 'Reusable' ? 'Working item in good physical condition.' : suggested === 'Repairable' ? 'Not working with a repairable battery issue.' : 'Poor condition or damage makes material recovery the safest path.'}</p>
              </div>
            </div>
            <div className="py-[17px] px-[21px] max-[430px]:px-[14px] border-b border-t border-[var(--border)]">
              <h4 className="text-[14px] m-0 mb-[11px]">Final classification</h4>
              <div className="grid grid-cols-4 max-[700px]:grid-cols-2 gap-2">
                {outcomes.map(({ name, icon: Icon, copy }) => {
                  const active = classification === name
                  const tone = outcomeStyles[name]
                  return (
                    <button
                      type="button"
                      className={`min-h-[100px] py-3 px-[7px] border rounded-[9px] flex items-center justify-center flex-col relative text-[#475569] bg-[#fff] ${
                        active ? `border-2 ${tone.card}` : 'border-[var(--border)]'
                      }`}
                      key={name}
                      onClick={() => { setClassification(name); setSaved(false) }}
                    >
                      <span
                        className={`w-[35px] h-[35px] mb-[7px] grid place-items-center rounded-[8px] [&_svg]:w-[17px] ${
                          active ? tone.icon : 'text-[var(--muted)] bg-[#f0f2f1]'
                        }`}
                      >
                        <Icon />
                      </span>
                      <strong className="text-[13px]">{name}</strong>
                      <small className="text-[var(--muted)] text-[13px] mt-[3px]">{copy}</small>
                      <i className="absolute right-[6px] top-[6px] w-[17px] h-[17px] grid place-items-center rounded-full text-[#fff] bg-[var(--primary)] [&_svg]:w-[10px]">
                        {active && <Check />}
                      </i>
                    </button>
                  )
                })}
              </div>
              {classification !== suggested && (
                <p className="flex items-center gap-[5px] text-[#64748B] text-[13px] mt-[10px] mb-0 [&_svg]:w-[13px]">
                  <CircleHelp /> Differs from the rule-based suggestion. Add a note to document your decision.
                </p>
              )}
            </div>
            <div className="mt-0 mx-[21px] max-[430px]:mx-[14px] mb-[15px] py-[11px] px-[13px] flex gap-[9px] items-center rounded-[8px] text-[var(--primary)] bg-[var(--primary-light)] [&>svg]:w-[19px]">
              <Coins />
              <div className="flex flex-col gap-[3px]">
                <span className="text-[var(--muted)] text-[13px]">Points preview</span>
                <strong className="text-[13px]">User will earn {points} pts</strong>
              </div>
            </div>
            <Button
              size="lg"
              full
              className="w-[calc(100%-42px)] max-[430px]:w-[calc(100%-28px)] mx-[21px] max-[430px]:mx-[14px] mb-[21px]"
              onClick={() => { setSaved(true); notify(`Assessment saved as ${classification}`) }}
            >
              Save assessment
            </Button>
          </Card>
          {saved && <OutcomeFollowUp classification={classification} setClassification={(next) => { setClassification(next); setSaved(true) }} notify={notify} />}
        </div>
      </div>
    </>
  )
}
