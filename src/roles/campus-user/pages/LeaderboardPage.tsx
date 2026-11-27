
import { useState } from 'react'
import { ChevronDown, ChevronUp, Crown, Leaf, Medal } from 'lucide-react'
import { Card } from '../../../shared/components/Card'
import { Avatar } from '../../../shared/components/Avatar'
import { PageHeading } from '../../../shared/components/PageHeading'
import { Tabs } from '../../../shared/components/Tabs'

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

  const renderRow = (person: LeaderboardPerson) => {
    const isMe = person.name === currentUserName

    return (
      <div className={isMe ? 'current-user' : ''} key={person.rank}>
        <strong>#{person.rank}</strong>

        <span>
          <Avatar name={person.name} small />
          <b>{person.name}</b>
          {isMe && <small>You</small>}
        </span>

        <span className={`tier-label ${person.tier.toLowerCase()}`}>
          {person.tier === 'Gold' && <Crown size={12} />}
          {person.tier}
        </span>

        <b>{person.points}</b>

        <span className="rank-recycled">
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
          <div className="rewards-tabs">
            <Tabs
              tabs={['This Month', 'All Time']}
              active={period}
              onChange={setPeriod}
            />
          </div>
        }
      />

      <div className="podium">
        <Card className="podium-person second">
          <Avatar name="Nur Aina" />
          <Medal className="podium-medal" />
          <strong>Nur Aina</strong>
          <span>2,320 pts</span>
          <i>2</i>
        </Card>

        <Card className="podium-person first">
          <span className="crown"><Crown /></span>
          <Avatar name="Daniel Tan" />
          <Medal className="podium-medal" />
          <strong>Daniel Tan</strong>
          <span>2,680 pts</span>
          <i>1</i>
        </Card>

        <Card className="podium-person third">
          <Avatar name="Chloe Ong" />
          <Medal className="podium-medal" />
          <strong>Chloe Ong</strong>
          <span>2,150 pts</span>
          <i>3</i>
        </Card>
      </div>

      <Card className="rank-table">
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
            <div className="rank-expand-row">
              <button
                type="button"
                className="rank-expand-button"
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
                className="rank-extra-rows"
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
