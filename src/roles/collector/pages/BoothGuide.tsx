import { useStaffWorkspace } from '@/state/AppContext'

const sections = [
  [
    'Intake, Rejections & Evidence Photo',
    'Accept all electronics: Take in working, damaged, or swollen-battery devices. Record category, size tier, and model description only.',
    'No Collector weighing: Technicians record bench weight and recyclable material breakdown upon receipt.',
    'Reject non-e-waste only: Select a rejection reason and notes, capture evidence, and return the item immediately.',
    'Mandatory 1 evidence photo: Every acceptance and rejection requires one JPEG, PNG, or WebP compressed under 500 KB. Retakes replace the photo.',
    'Same-account sync: Print and attach the plain-text item tag label (APC-XXXXXX, category, size tier, box/hazard flag — no QR code). Technicians verify items visually by tag code, photo, and details without QR scanning.',
  ],
  [
    '2-Box Segregation & Shift Handover',
    'Normal vs. Fireproof Box: Place swollen or leaking batteries in the Fireproof Box (72h Tech SLA) and all other electronics in the Normal Box (120h Tech SLA).',
    "Final hazard flag: You may correct an item's hazard flag before shift handover with an audit reason. Once handed over, the flag is final for Technicians.",
    'Auto-assignment: After completing the 2-hour shift (auto-closes at slot end), place both boxes in the Technician Room cabinets and submit the shift in Collected Items. The least-loaded active Technician receives it automatically.',
    'Tie-breaking rule: Fewest awaiting + owned open items first, then longest since last confirmation (never confirmed first), then lowest staff ID.',
    'Cancel handover window: You can only cancel a submitted handover before the assigned Technician completes checklist receipt.',
  ],
  [
    'Roster Lock, Deposit Stake & Cash Payouts',
    'Weekly roster cycle: Claim Mon–Sat. Drops require Admin approval (0 pts). Empty slots are snapshotted Sat 23:59 MYT; Sun 00:00 MYT locks the roster.',
    'Opening deadlines: Confirm attendance 120–30 minutes before duty (T−120 to T−30) and open within 15 minutes of start (T+15). Either miss deducts 25 virtual stake points.',
    'Virtual stake vs. cash: Deposit stake (75 / 50 / 25 / <25 pts → 3 / 2 / 1 / 0 weekly claims) is non-redeemable. Below 25 requires Admin reset; existing claims remain scheduled.',
    'Shift payouts (1 pt = RM 1.00): Completing the 2-hour shift (auto-closes at slot end) credits +30 pts for the first weekly shift and +20 pts for each additional shift (up to 70 pts/wk). Keep your PAY-ID for staff payout records (instant disbursement, status PAID).',
    'Sun 23:59 empty-slot miss: Deducts 10 earned points (floored at 0) only if empty slots existed at lock, age ≥ 28 days, no no-show, 0 completed duties this week, and < 3 duties in the prior 4 weeks.',
  ],
  [
    'Live Queue Rotation & Automated Strikes',
    '60-second skip lock: Each called visitor locks Skip for 60 seconds. Pausing the booth preserves the exact remaining milliseconds.',
    'Priority rotation (3 skips max): Skips 1 and 2 rotate behind the first Normal visitor and any consecutive Priority visitors there (or the back if none). Skip 3 issues a no-show, +1 strike, and Normal queue opt-in.',
    'Normal walk-ins: Registered APU users (2 skips max) move to the back once, then get +1 strike and a 5-minute account cooldown. Guests leave on skip 1 with a registration prompt and 5-minute browser cooldown (0 strikes).',
    'Strike expiry & penalties: All active strikes reset together 6 months after the latest strike (or unsuspension date; clock paused during suspension). Strike 3 freezes the user in read-only mode until Admin unsuspends (keeping all 3 strikes). Strike 5 permanently bans the account.',
    'No manual waiving: Automated queue strikes and cooldowns cannot be waived manually.',
  ],
]

export function BoothGuide() {
  const {
    data: { settings: s },
  } = useStaffWorkspace()
  const rates = (v: string) =>
    v
      .replace('72h Tech', `${s.hazardHours}h Tech`)
      .replace('120h Tech', `${s.normalHours}h Tech`)
      .replace('deducts 25', `deducts ${s.stakeLoss}`)
      .replace('+30 pts', `+${s.first} pts`)
      .replace('+20 pts', `+${s.extra} pts`)
      .replace('70 pts/wk', `${s.first + 2 * s.extra} pts/wk`)
      .replace('Deducts 10', `Deducts ${s.miss}`)
      .replace('age ≥ 28 days', `age ≥ ${s.collectorGraceDays} days`)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] sm:text-[22px] font-extrabold text-[#0F172A] tracking-tight">
          Booth Guide &amp; SOP
        </h1>
        <p className="text-[12.5px] text-[#64748B] mt-0.5">
          Atrium Booth A operating procedures, segregation rules, and queue rotation policies.
        </p>
      </div>

      {s.guideSop && s.guideSop.trim() && (
        <section className="rounded-lg border border-blue-200 bg-blue-50/50 p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14.5px] font-bold text-[#0F172A]">Admin Published Booth SOP</h2>
            <span className="rounded-md bg-white border border-blue-200 px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
              Live Policy
            </span>
          </div>
          <p className="m-0 whitespace-pre-wrap text-[13px] leading-relaxed text-[#1E3A8A]">
            {s.guideSop}
          </p>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map(([heading, ...lines], i) => (
          <section
            key={heading}
            className="rounded-lg border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,30,54,0.05)]"
          >
            <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-blue-200 bg-blue-50 text-[12px] font-bold text-[#1D4ED8] tabular-nums">
                0{i + 1}
              </span>
              <h2 className="text-[15px] font-bold text-[#0F172A]">{heading}</h2>
            </div>
            <ul className="grid gap-3 pl-5 list-disc text-[13px] leading-[1.6] text-slate-600 marker:text-[#1D4ED8]">
              {lines.map((l) => {
                const idx = l.indexOf(':')
                return (
                  <li key={l}>
                    <strong className="text-[#0F172A]">{l.slice(0, idx + 1)}</strong>
                    {rates(l.slice(idx + 1))}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
