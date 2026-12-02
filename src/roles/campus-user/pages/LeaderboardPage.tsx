
import { useState } from 'react'
import { ChevronDown, ChevronUp, Crown, Leaf, Medal } from 'lucide-react'
import { Card } from '@/shared/components/Card'
import { Avatar } from '@/shared/components/Avatar'
import { PageHeading } from '@/shared/components/PageHeading'
import { Tabs } from '@/shared/components/Tabs'

type LeaderboardPerson = {
  rank: number
  name: string
  tier: 'Gold' | 'Silver'
  points: string
  recycledKg: string
}

const currentUserName = 'Michelle Lee'

// Mock data: replace with leaderboard API data later.
const people: LeaderboardPerson[] = [
  { rank: 4, name: 'Irfan Hakim', tier: 'Gold', points: '1,820', recycledKg: '13.2' },
  { rank: 5, name: 'Siti Nur', tier: 'Gold', points: '1,710', recycledKg: '11.8' },
  { rank: 6, name: 'Jason Wong', tier: 'Silver', points: '1,590', recycledKg: '10.4' },
  { rank: 7, name: 'Demo Member 7', tier: 'Silver', points: '1,520', recycledKg: '10.0' },
  { rank: 8, name: 'Demo Member 8', tier: 'Silver', points: '1,470', recycledKg: '9.6' },
  { rank: 9, name: 'Demo Member 9', tier: 'Silver', points: '1,420', recycledKg: '9.2' },
  { rank: 10, name: 'Demo Member 10', tier: 'Silver', points: '1,380', recycledKg: '9.0' },
  { rank: 11, name: 'Demo Member 11', tier: 'Silver', points: '1,330', recycledKg: '8.8' },
  { rank: 12, name: 'Michelle Lee', tier: 'Silver', points: '1,240', recycledKg: '8.6' },
  { rank: 13, name: 'Arjun Patel', tier: 'Silver', points: '1,190', recycledKg: '8.1' },
]

export function LeaderboardScreen() {
  const [period, setPeriod] = useState('This Month')
  const [expanded, setExpanded] = useState(false)

  const myRow = people.find(person => person.name === currentUserName)

  const topRows = people.filter(
    person => person.rank >= 4 && person.rank <= 6
  )

  const skippedRows = myRow
    ? people.filter(person => person.rank > 6 && person.rank < myRow.rank)
    : []

  const showOwnRowSeparately =
    myRow && !topRows.some(person => person.name === currentUserName)

  const tierBadgeCls: Record<string, string> = {
    gold: 'text-[#B45309] bg-[#FEF3C7] border-[#FDE68A]',
    silver: 'text-[#475569] bg-[#F1F5F9] border-[#CBD5E1]',
    bronze: 'text-[#9A3412] bg-[#FFEDD5] border-[#FED7AA]',
    champion: 'text-[#0369A1] bg-[#E0F2FE] border-[#BAE6FD]',
  }

  const podiumBase =
    'podium-person w-[31%] min-h-[150px] pt-[35px] px-3 pb-[15px] flex items-center flex-col relative max-[767px]:w-[33%] max-[767px]:min-h-[128px] max-[767px]:pt-[30px] max-[767px]:px-[6px] max-[767px]:pb-3 max-[460px]:min-h-[135px] [&_.avatar]:w-[54px] [&_.avatar]:h-[54px] [&_.avatar]:absolute [&_.avatar]:top-[-28px] max-[767px]:[&_.avatar]:w-11 max-[767px]:[&_.avatar]:h-11 max-[767px]:[&_.avatar]:top-[-22px] max-[460px]:[&_.avatar]:top-[-23px] [&_.avatar]:shadow-[0_0_0_3px_#fff,0_0_0_5px_var(--ring,#E2E8F0)] [&_strong]:text-[14px] max-[767px]:[&_strong]:text-[13px] max-[767px]:[&_strong]:text-center [&>i]:w-[31px] [&>i]:h-[31px] [&>i]:grid [&>i]:place-items-center [&>i]:rounded-full [&>i]:not-italic [&>i]:font-bold [&>i]:text-[#fff] [&>i]:bg-[linear-gradient(135deg,var(--metal-from),var(--metal-to))] [&>i]:shadow-[0_2px_6px_rgba(15,23,42,0.12)] [&>span:not(.avatar):not(.crown)]:text-[13px] [&>span:not(.avatar):not(.crown)]:mt-[5px] [&>span:not(.avatar):not(.crown)]:mb-3 [&>span:not(.avatar):not(.crown)]:text-[var(--muted)] [&>span:not(.avatar):not(.crown)]:font-semibold'

  const renderRow = (person: LeaderboardPerson) => {
    const isMe = person.name === currentUserName
    const tierKey = person.tier.toLowerCase()

    return (
      <div
        className={
          isMe
            ? 'current-user bg-[#EFF6FF] border-l-4 border-l-[#2563EB] min-h-[64px] [&>span:nth-child(2)_small]:py-[2px] [&>span:nth-child(2)_small]:px-2 [&>span:nth-child(2)_small]:rounded-full [&>span:nth-child(2)_small]:bg-[#2563EB] [&>span:nth-child(2)_small]:text-[#fff] [&>span:nth-child(2)_small]:text-[12px] [&>span:nth-child(2)_small]:font-semibold'
            : ''
        }
        key={person.rank}
      >
        <strong>#{person.rank}</strong>

        <span>
          <Avatar name={person.name} small />
          <b>{person.name}</b>
          {isMe && <small>You</small>}
        </span>

        <span className={`tier-label ${tierKey} inline-flex items-center gap-1 w-fit py-[3px] px-[10px] rounded-full border border-transparent text-[13px] font-semibold [&_svg]:flex-none ${tierBadgeCls[tierKey] || ''}`}>
          {person.tier === 'Gold' && <Crown size={12} />}
          {person.tier}
        </span>

        <b>{person.points}</b>

        <span className="inline-flex items-center gap-[6px] font-semibold text-[var(--text)] [&_svg]:flex-none [&_svg]:text-[#16A34A] [&_svg]:stroke-[#16A34A]">
          <Leaf size={14} />
          {person.recycledKg} kg
        </span>
      </div>
    )
  }

  return (
    <>
      <PageHeading
        title="Leaderboard"
        action={
          <div className="rewards-tabs m-0 flex-none [&_.tabs]:inline-flex [&_.tabs]:w-auto [&_.tabs]:p-1 [&_.tabs]:gap-[2px] [&_.tabs]:border-0 [&_.tabs]:rounded-full [&_.tabs]:bg-[#F1F5F9] [&_.tabs]:overflow-visible max-[639px]:[&_.tabs]:p-[3px] [&_.tabs_button]:h-9 [&_.tabs_button]:px-[18px] [&_.tabs_button]:border-0 [&_.tabs_button]:rounded-full [&_.tabs_button]:bg-transparent [&_.tabs_button]:text-[#475569] [&_.tabs_button]:text-[14px] [&_.tabs_button]:font-medium max-[767px]:[&_.tabs_button]:h-[34px] max-[767px]:[&_.tabs_button]:px-4 max-[767px]:[&_.tabs_button]:text-[14px] max-[767px]:[&_.tabs_button]:flex-none max-[639px]:[&_.tabs_button]:h-7 max-[639px]:[&_.tabs_button]:px-[10px] max-[639px]:[&_.tabs_button]:text-[12px] max-[639px]:[&_.tabs_button]:whitespace-nowrap [&_.tabs_button.active]:bg-[#fff] [&_.tabs_button.active]:text-[#2563EB] [&_.tabs_button.active]:font-semibold [&_.tabs_button.active]:shadow-[0_1px_2px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.06)] [&_.tabs_button.active]:border-b-0">
            <Tabs
              tabs={['This Month', 'All Time']}
              active={period}
              onChange={setPeriod}
            />
          </div>
        }
      />

      <div className="podium flex items-end justify-center gap-[14px] mt-[62px] mx-auto mb-6 max-w-[710px] max-[767px]:gap-2 max-[767px]:mx-0 max-[767px]:mb-4 max-[460px]:mt-[55px]">
        <Card className={`${podiumBase} second [--ring:#94A3B8] [--metal-from:#94A3B8] [--metal-to:#64748B] [--metal-dark:#475569] [--metal-light:#E2E8F0] [&_.avatar]:!bg-[#F1F5F9] [&_.avatar]:!text-[#475569]`}>
          <Avatar name="Nur Aina" />
          <Medal className="w-[22px] h-[22px] mt-1 mb-2 text-[var(--metal-dark,#64748B)] fill-[var(--metal-light,#E2E8F0)]" />
          <strong>Nur Aina</strong>
          <span>2,320 pts</span>
          <i>2</i>
        </Card>

        <Card className={`${podiumBase} first min-h-[183px] max-[767px]:min-h-[150px] max-[460px]:min-h-[165px] [--ring:#F59E0B] [--metal-from:#FBBF24] [--metal-to:#D97706] [--metal-dark:#B45309] [--metal-light:#FDE68A] bg-[linear-gradient(#FFFBEB,#FFFFFF)] border-[#F59E0B] [&_.avatar]:!bg-[#FEF3C7] [&_.avatar]:!text-[#92400E]`}>
          <span className="crown absolute top-[-57px] [&_svg]:w-[25px] text-[#F59E0B] [&_svg]:fill-[#FDE68A]"><Crown /></span>
          <Avatar name="Daniel Tan" />
          <Medal className="w-[22px] h-[22px] mt-1 mb-2 text-[var(--metal-dark,#64748B)] fill-[var(--metal-light,#E2E8F0)]" />
          <strong>Daniel Tan</strong>
          <span>2,680 pts</span>
          <i>1</i>
        </Card>

        <Card className={`${podiumBase} third [--ring:#D97706] [--metal-from:#D97706] [--metal-to:#B45309] [--metal-dark:#9A3412] [--metal-light:#FED7AA] [&_.avatar]:!bg-[#FFEDD5] [&_.avatar]:!text-[#9A3412]`}>
          <Avatar name="Chloe Ong" />
          <Medal className="w-[22px] h-[22px] mt-1 mb-2 text-[var(--metal-dark,#64748B)] fill-[var(--metal-light,#E2E8F0)]" />
          <strong>Chloe Ong</strong>
          <span>2,150 pts</span>
          <i>3</i>
        </Card>
      </div>

      <Card className="rank-table overflow-hidden max-[767px]:overflow-hidden [font-variant-numeric:proportional-nums] mb-4 [&>div]:grid [&>div]:grid-cols-[64px_minmax(180px,1fr)_110px_110px_110px] max-[767px]:[&>div]:grid-cols-[40px_minmax(0,1fr)_auto] [&>div]:items-center [&>div]:px-[18px] max-[767px]:[&>div]:px-4 max-[767px]:[&>div]:gap-2 [&_.rank-head]:h-9 [&_.rank-head]:text-[var(--muted)] [&_.rank-head]:bg-[#f8faf9] [&_.rank-head]:text-[13px] [&_.rank-head]:uppercase [&_.rank-head]:tracking-[0.5px] [&>div:not(.rank-head)]:min-h-[58px] [&>div:not(.rank-head)]:border-t [&>div:not(.rank-head)]:border-[var(--border)] [&>div:not(.rank-head)]:text-[13px] [&>div>span:nth-child(2)]:flex [&>div>span:nth-child(2)]:items-center [&>div>span:nth-child(2)]:gap-[9px] max-[767px]:[&>div>span:nth-child(3)]:hidden max-[767px]:[&>div>span:nth-child(5)]:hidden max-[767px]:[&>div>span:nth-child(2)_b]:overflow-hidden max-[767px]:[&>div>span:nth-child(2)_b]:text-ellipsis max-[767px]:[&>div>span:nth-child(2)_b]:whitespace-nowrap [&>div>b]:text-[15px] [&>div>b]:text-[var(--solder)]">
        <div className="rank-head">
          <span>Rank</span>
          <span>Member</span>
          <span>Tier</span>
          <span>Points</span>
          <span>Recycled</span>
        </div>

        {topRows.map(renderRow)}

        {skippedRows.length > 0 && (
          <>
            <div className="!block !w-full min-h-[44px] !p-0 bg-[#f8fafc]">
              <button
                type="button"
                className="flex items-center justify-center gap-2 w-full min-h-[44px] py-2 px-[14px] bg-transparent text-[#64748b] border-0 cursor-pointer [font:inherit] text-[13px] font-semibold hover:bg-[#eef2ff] hover:text-[#1d4ed8] focus-visible:outline-2 focus-visible:outline-[#2563eb] focus-visible:outline-offset-[-3px]"
                onClick={() => setExpanded(value => !value)}
                aria-expanded={expanded}
                aria-controls="leaderboard-skipped-ranks"
              >
                {expanded
                  ? <ChevronUp size={18} />
                  : <ChevronDown size={18} />
                }

                <span>
                  {expanded
                    ? 'Show less'
                    : `···  Show ranks 7–${myRow!.rank - 1}`}
                </span>
              </button>
            </div>

            {expanded && (
              <div
                className="!block min-h-0 !p-0 border-t-0 !w-full [&>div]:grid [&>div]:grid-cols-[64px_minmax(180px,1fr)_110px_110px_110px] [&>div]:items-center [&>div]:min-h-[58px] [&>div]:px-[18px] [&>div]:border-t [&>div]:border-[var(--border)] [&>div]:text-[13px] [&>div>span:nth-child(2)]:flex [&>div>span:nth-child(2)]:items-center [&>div>span:nth-child(2)]:gap-[9px] max-[767px]:[&>div]:!grid-cols-[40px_minmax(0,1fr)_auto] max-[767px]:[&>div]:gap-2 max-[767px]:[&>div]:px-4 max-[767px]:[&>div>span:nth-child(3)]:hidden max-[767px]:[&>div>span:nth-child(5)]:hidden"
                id="leaderboard-skipped-ranks"
              >
                {skippedRows.map(renderRow)}
              </div>
            )}
          </>
        )}

        {showOwnRowSeparately && renderRow(myRow)}
      </Card>
    </>
  )
}
