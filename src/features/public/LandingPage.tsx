import { useState } from 'react'
import { booths } from './booths'
import { sectionTitleClass, subtitleClass, btnBase, btnOutline } from './classNames'

const landingAssets = `${import.meta.env.BASE_URL}images/landing/`
const landingHeading = 'm-0 text-[#202830] text-[32px] leading-[40px] tracking-normal max-[767px]:text-[24px] max-[767px]:leading-[31px]'
const landingIntro = 'm-0 text-[#202830] text-[15px] leading-[22px] max-[767px]:text-[14px] max-[767px]:leading-[21px]'
const sectionAccent = 'before:mx-auto before:mb-6 before:block before:h-[3px] before:w-full before:max-w-[1152px] before:rounded-full before:bg-[#231F66] max-[767px]:before:max-w-[200px]'

const steps = [
  { label: 'Registered', description: ['You tag the device', 'with its APCycle QR'], icon: 'registered' },
  { label: 'Collected', description: ['A collector receives', 'it at the booth'], icon: 'collected' },
  { label: 'Assessed', description: ['A technician checks', 'what can be saved'], icon: 'assessed' },
  { label: 'Second life', description: ['Reused, repaired or responsibly recycled'], icon: 'second-life' },
]

const dropOffOptions = {
  guest: {
    title: 'Guest',
    access: '(Walk-in / No Account)',
    action: 'Join as a Guest',
    icon: 'guest',
    mobileBullet: 'guest-bullet-mobile',
    features: [
      { label: 'Walk-in only', description: 'Join the on-site queue directly at the booth', icon: 'guest-walk-in' },
      { label: 'Live queue status', description: 'Check your current queue position during your active visit', icon: 'guest-queue' },
      { label: 'Safe & responsible', description: 'Full data-wiping protection included, with no eco-points earned', icon: 'guest-safety' },
    ],
  },
  campus: {
    title: 'Student & Faculty',
    access: '(With Account)',
    action: 'Create Account',
    icon: 'student',
    mobileBullet: 'student-check-mobile',
    features: [
      { label: 'Priority booking', description: 'Reserve a drop-off slot 1–3 days in advance', icon: 'student-booking' },
      { label: 'Full item tracking', description: 'Follow your device journey after drop-off & view history', icon: 'student-tracking' },
      { label: 'Earn eco-points', description: 'Collect points and redeem campus vouchers', icon: 'student-points' },
    ],
  },
}

const boothIcons = {
  A: { location: 'booth-a-location', schedule: 'booth-a-schedule' },
  B: { location: 'booth-b-location', schedule: 'booth-b-schedule' },
  C: { location: 'booth-c-location', schedule: 'booth-c-schedule' },
  D: { location: 'booth-d-location', schedule: 'booth-a-schedule' },
}

function LandingIcon({ icon, mobile, className = '' }: { icon: string; mobile: string; className?: string }) {
  return (
    <picture className={className}>
      <source media="(max-width: 767px)" srcSet={`${landingAssets}${mobile}.svg`} />
      <img className="block" src={`${landingAssets}${icon}.svg`} alt="" />
    </picture>
  )
}

function DropOffOption({ option, recommended = false, onChoose }: {
  option: typeof dropOffOptions[keyof typeof dropOffOptions]
  recommended?: boolean
  onChoose: () => void
}) {
  return (
    <article className={`relative min-w-0 rounded-[14px] border-2 px-4 pt-5 pb-[18px] font-['Inter',system-ui,sans-serif] text-[#202830] shadow-[0_3px_3px_rgba(13,23,28,0.09)] motion-safe:transition-shadow hover:shadow-[0_4px_12px_rgba(13,23,28,0.16)] max-[767px]:rounded-[12px] ${
      recommended
        ? 'border-[#7FB2B0] bg-[#E0EEFA] max-[767px]:min-h-[250px]'
        : 'border-transparent bg-white max-[767px]:min-h-[258px]'
    }`}>
      {recommended && (
        <span className="absolute -top-px right-[10px] inline-flex min-h-8 -translate-y-1/2 items-center whitespace-nowrap rounded-full bg-[#327F86] px-4 font-['Schibsted_Grotesk',sans-serif] text-[14px] leading-5 font-bold text-white max-[767px]:min-h-7 max-[767px]:px-3.5 max-[767px]:text-[12px]">
          Recommended
        </span>
      )}
      <h3 className="m-0 text-[20px] leading-[23px] font-normal tracking-normal text-[#202830] min-[768px]:max-[950px]:text-[15px] max-[767px]:text-[16px]">
        <button
          type="button"
          className={`flex min-h-12 w-full cursor-pointer items-center gap-[10px] border-0 bg-transparent p-0 text-left text-inherit after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:outline-[3px] focus-visible:after:outline-[#1479D6] max-[767px]:after:rounded-[12px] ${
            recommended ? 'max-[350px]:gap-1' : ''
          }`}
          onClick={onChoose}
        >
          <LandingIcon icon={option.icon} mobile={`${option.icon}-mobile`} className="shrink-0" />
          <span className={recommended ? 'whitespace-nowrap max-[400px]:text-[clamp(12px,calc(4vw_-_0.8px),16px)]' : undefined}>
            <strong>{option.title}</strong>{' '}
            <span>{option.access}</span>
            <span className="sr-only"> · {option.action}</span>
          </span>
        </button>
      </h3>
      <ul className="m-0 mt-3 grid list-none gap-[9px] p-0 text-[15px] leading-[21px] max-[767px]:text-[14px]">
        {option.features.map(({ label, description, icon }) => (
          <li className="flex items-start gap-2" key={label}>
            <LandingIcon icon={icon} mobile={option.mobileBullet} className="mt-[3px] shrink-0" />
            <span><strong>{label}:</strong> {description}</span>
          </li>
        ))}
      </ul>
    </article>
  )
}

const stats = [
  ['2,480+', 'Items recovered'],
  ['8.2 tonnes', 'E-waste diverted'],
  ['94%', 'Recovery rate'],
]

const faqItems = [
  {
    question: 'What devices can I drop off?',
    answer: 'You can bring used phones, laptops, tablets and other small electronic devices to an APCycle collection booth.',
  },
  {
    question: 'How do I track a device I have dropped off?',
    answer: 'Sign in, register the device and attach its APCycle QR tag. You can then follow its collection and assessment status.',
  },
  {
    question: 'Can I join the queue without an account?',
    answer: 'Yes. Choose Join Queue on your phone and scan the QR code displayed at the collection booth.',
  },
  {
    question: 'Who can use APCycle?',
    answer: 'APU students and faculty can create an account to register devices. Guests can use the booth QR code to join the queue.',
  },
  {
    question: 'What happens after my device is assessed?',
    answer: 'The technician records whether it can be reused, repaired or responsibly recycled, and the device status is updated in APCycle.',
  },
]

const boothDays: Record<string, string[]> = {
  A: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  B: ['Tue', 'Thu'],
  C: ['Wed'],
  D: ['Mon', 'Fri'],
}

function getCampusWeekday() {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date())
}

export function LandingPage({
  onLogin,
  onCreateAccount,
  onJoinQueue,
}: {
  onLogin: () => void
  onCreateAccount: () => void
  onJoinQueue: () => void
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const today = getCampusWeekday()

  return (
    <main className="flex-1">
      <section className="bg-[linear-gradient(180deg,#24282F_0%,#343D4D_33.333%,#126AC2_66.667%,#168CE4_100%)] text-[#fff]">
        <div className="max-w-[1440px] mx-auto min-h-[490px] py-[25px] px-16 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-5 max-[1100px]:px-8 max-[767px]:flex max-[767px]:flex-col max-[767px]:items-stretch max-[767px]:min-h-[493px] max-[767px]:pt-[27px] max-[767px]:px-6 max-[767px]:pb-9 max-[767px]:gap-3">
          <div>
            <p className="text-[#D5E5F7] text-[14px] font-bold m-0 mb-[26px] max-[767px]:text-[11px] max-[767px]:mb-[22px]">
              APU SUSTAINABILITY INITIATIVE
            </p>
            <h1 className="text-[#FFFFFF] font-['Playfair_Display',Georgia,serif] font-normal text-[clamp(40px,4.6vw,66px)] leading-[1.24] m-0 mb-[26px] tracking-[-0.02em] max-[767px]:text-[35px] max-[767px]:leading-[1.32] max-[767px]:mb-[14px] max-[350px]:text-[30px]">
              Drop it. Track it.
              <span className="block text-[#E0EDFF] text-[0.925em] max-[767px]:text-[32px] max-[350px]:text-[27px]">
                Give it a second life.
              </span>
            </h1>
            <p className="max-w-[625px] text-[#D5E5F7] text-[19px] leading-[1.55] m-0 max-[767px]:text-[14px] max-[767px]:leading-[1.5]">
              Hand in old devices at a campus booth and follow each one from drop-off to reuse,
              repair or recycling.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-7 max-[767px]:hidden">
              <a className={`${btnBase} ${btnOutline} rounded-full no-underline`} href="#booth-slots">
                View Booth Slots
              </a>
              <button className={`${btnBase} rounded-full border border-[#104C92] bg-[#104C92] text-white hover:bg-[#0C3E79]`} onClick={onCreateAccount}>
                Create Account
              </button>
            </div>
          </div>
          <img
            className="w-[min(100%,440px)] aspect-square object-contain justify-self-end max-[767px]:w-[222px] max-[767px]:h-[222px] max-[767px]:self-center max-[767px]:max-w-full"
            src={`${import.meta.env.BASE_URL}images/login-retro.png`}
            alt="Floating vintage computer and electronic components"
          />
          <div className="hidden max-[767px]:flex max-[767px]:w-full gap-2">
            <button className={`${btnBase} flex-1 rounded-[9px] bg-[#104C92] text-white`} onClick={onLogin}>
              Sign in
            </button>
            <button className={`${btnBase} flex-1 rounded-[9px] bg-[#E0EDFF] text-[#104C92]`} onClick={onJoinQueue}>
              Join Queue
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto flex flex-col gap-6 pt-[28px] px-16 pb-12 max-[1100px]:px-8 max-[767px]:px-6 max-[767px]:pb-9">
        <section id="how-it-works" className="scroll-mt-[92px] text-center">
          <h2 className={landingHeading}>How APCycle works</h2>
          <p className={`${landingIntro} mt-[2px] max-[767px]:mt-1`}>From drop-off to a second life.</p>
          <div className="mt-[29px] grid grid-cols-4 gap-4 max-[767px]:mt-[30px] max-[767px]:grid-cols-2 max-[767px]:gap-y-[30px]">
            {steps.map(({ label, description, icon }) => (
              <article
                className="relative min-h-[142px] rounded-[13px] bg-white px-[10px] pt-[45px] pb-3 shadow-[0_6.5px_8.7px_rgba(10,20,28,0.1)] max-[767px]:min-h-[124px] max-[767px]:rounded-[6px] max-[767px]:pt-[31px] max-[767px]:shadow-[0_3px_4px_rgba(10,20,28,0.1)]"
                key={label}
              >
                <span className="absolute -top-4 left-1/2 grid size-12 -translate-x-1/2 place-items-center rounded-full bg-[#0D2B40] shadow-[0_2px_4px_rgba(0,0,0,0.12)] max-[767px]:size-10">
                  <LandingIcon icon={icon} mobile={`${icon}-mobile`} />
                </span>
                <h3 className="m-0 text-[18px] leading-[27px] tracking-normal text-[#202830] max-[767px]:text-[14px] max-[767px]:leading-[22px]">{label}</h3>
                <p className="m-0 text-[14px] leading-[30px] max-[767px]:mt-1 max-[767px]:text-[12px] max-[767px]:leading-4">
                  {description.map((line, index) => (
                    <span className="min-[1200px]:block" key={line}>{index > 0 ? ' ' : ''}{line}</span>
                  ))}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="min-h-[124px] bg-[#343D4D] rounded-[12px] grid grid-cols-3 items-center text-center py-6 px-2 text-[#fff] gap-[6px] max-[767px]:min-h-[100px] max-[767px]:py-5 max-[767px]:px-1 max-[767px]:gap-[3px]" aria-label="Environmental impact">
          {stats.map(([value, label]) => (
            <div key={label}>
              <strong className="block text-[30px] leading-[1.3] max-[767px]:text-[19px] max-[350px]:text-[17px]">{value}</strong>
              <span className="block text-[#D5E5F7] text-[14px] mt-[5px] max-[767px]:text-[11px] max-[350px]:text-[10px]">{label}</span>
            </div>
          ))}
        </section>

        <section id="drop-off" className={`scroll-mt-[92px] ${sectionAccent}`}>
          <div className="text-center">
            <h2 className={landingHeading}>Choose how you drop off</h2>
            <p className={`${landingIntro} mt-[5px] max-[767px]:mt-2`}>
              Drop off anytime as a guest, or sign in with your campus account for priority access and rewards.
            </p>
          </div>
          <div className="mt-[22px] grid grid-cols-2 gap-6 max-[767px]:mt-[18px] max-[767px]:grid-cols-1 max-[767px]:gap-[14px]">
            <DropOffOption option={dropOffOptions.guest} onChoose={onJoinQueue} />
            <DropOffOption option={dropOffOptions.campus} recommended onChoose={onCreateAccount} />
          </div>
        </section>

        <section id="booth-slots" className={`scroll-mt-[92px] ${sectionAccent}`}>
          <div className="text-center max-[767px]:text-left">
            <h2 className={landingHeading}>Collection booth slots</h2>
            <p className={`${landingIntro} mt-[2px] max-[767px]:mt-[3px]`}>Check the schedule before you visit.</p>
          </div>
          <ul className="m-0 mt-4 list-none rounded-[22px] bg-white p-0 shadow-[0_4px_13px_rgba(14,32,48,0.1)] max-[767px]:grid max-[767px]:gap-[10px] max-[767px]:rounded-none max-[767px]:bg-transparent max-[767px]:shadow-none">
            {booths.map(b => {
              const isOpen = boothDays[b.id]?.includes(today) ?? false
              const icons = boothIcons[b.id]
              return (
                <li
                  className={`relative grid min-h-16 grid-cols-[28%_32%_minmax(0,1fr)_100px] items-center pl-6 pr-[42px] not-last:after:absolute not-last:after:inset-x-5 not-last:after:bottom-0 not-last:after:h-px not-last:after:bg-[#E5E7EB] max-[1050px]:grid-cols-[27%_30%_minmax(0,1fr)_82px] max-[1050px]:px-4 max-[767px]:min-h-[109px] max-[767px]:grid-cols-[minmax(0,1fr)_auto] max-[767px]:gap-x-2 max-[767px]:gap-y-[6px] max-[767px]:rounded-[10px] max-[767px]:bg-white max-[767px]:p-4 max-[767px]:after:hidden ${
                    isOpen ? 'before:absolute before:inset-y-[10px] before:left-0 before:w-[3px] before:bg-[#1479D6] max-[767px]:before:hidden' : ''
                  }`}
                  key={b.id}
                >
                  <h3 className="m-0 pr-2 text-[16px] leading-[23px] tracking-normal text-[#202830]">{b.name}</h3>
                  <span className="flex items-center gap-2 pr-2 text-[14px] leading-[18px] max-[767px]:col-span-2 max-[767px]:mt-[6px] max-[767px]:text-[12px]">
                    <LandingIcon className="shrink-0" icon={icons.location} mobile="booth-location-mobile" />
                    {b.location}
                  </span>
                  <span className="flex items-center gap-2 pr-2 text-[14px] leading-[18px] max-[767px]:col-span-2 max-[767px]:text-[12px]">
                    <LandingIcon className="shrink-0" icon={icons.schedule} mobile="booth-schedule-mobile" />
                    {b.days} {b.hours}
                  </span>
                  <span className={`inline-flex h-[26px] items-center justify-center whitespace-nowrap rounded-[5px] text-[12px] font-semibold max-[767px]:col-start-2 max-[767px]:row-start-1 max-[767px]:h-[21px] max-[767px]:rounded-[6px] max-[767px]:px-[6px] max-[767px]:text-[11px] max-[767px]:font-normal ${
                    isOpen ? 'bg-[#C7EDD9] text-[#10563B]' : 'bg-[#E9E9E9] text-[#202830]'
                  }`}>
                    {isOpen ? 'Open Today' : 'Off today'}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section id="faqs" className={`scroll-mt-[92px] ${sectionAccent}`}>
          <h2 className={`${sectionTitleClass} text-center`}>Frequently Asked Questions</h2>
          <p className={`${subtitleClass} text-center max-[767px]:mb-5`}>A few helpful details before you drop off.</p>
          <div className="flex flex-col gap-[10px]">
            {faqItems.map(({ question, answer }, i) => (
              <details className="group border border-[#C9D5E2] rounded-[10px] bg-white px-4" key={question} open={openFaq === i}>
                <summary
                  className="min-h-[54px] cursor-pointer list-none flex items-center justify-between gap-4 text-[15px] font-semibold text-[#202830] [&::-webkit-details-marker]:hidden"
                  onClick={event => {
                    event.preventDefault()
                    setOpenFaq(current => current === i ? null : i)
                  }}
                >
                  {question}<span aria-hidden="true" className="text-[#104C92] text-[20px]">{openFaq === i ? '−' : '+'}</span>
                </summary>
                {openFaq === i && <p className="text-[#536474] text-[14px] leading-[1.5] mt-0 mb-4 pr-6">{answer}</p>}
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
