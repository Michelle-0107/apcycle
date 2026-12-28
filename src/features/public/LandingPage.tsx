import { useAuthoritativeNow } from '@/shared/components/useAuthoritativeNow'
import { useState } from 'react'
import { mockMode } from '@/services'
import { useSkeletonPreview } from '@/shared/components/skeletons'
import { booths } from './booths'
import { sectionTitleClass, subtitleClass, btnBase, btnOutline } from './classNames'
import { LandingPageSkeleton } from './skeletons'

const landingAssets = `${import.meta.env.BASE_URL}images/landing/`
const landingHeading = 'm-0 text-[#202830] text-[32px] leading-[40px] tracking-normal max-[768px]:text-[24px] max-[768px]:leading-[31px]'
const landingIntro = 'm-0 text-[#202830] text-[15px] leading-[22px] max-[768px]:text-[14px] max-[768px]:leading-[21px]'
const sectionAccent = 'before:mx-auto before:mb-6 before:block before:h-[3px] before:w-full before:max-w-[1152px] before:rounded-full before:bg-[#231F66] max-[768px]:before:max-w-[200px]'
const darkInteractive = 'focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 enabled:active:brightness-90'
const darkLinkInteractive = 'focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2 active:brightness-90'

const steps = [
  { label: 'Registered', description: ['Declare your device', 'for Atrium Booth A'], icon: 'registered', iconSize: 'size-[22px] max-[768px]:size-[18px]' },
  { label: 'Collected', description: ['A collector tags it', 'with a plain-text ID'], icon: 'collected', iconSize: 'size-6 max-[768px]:size-5' },
  { label: 'Assessed', description: ['A technician checks', 'what can be saved'], icon: 'assessed', iconSize: 'h-[26px] w-[22px] max-[768px]:h-[21px] max-[768px]:w-[18px]' },
  { label: 'Second life', description: ['Reused, repaired or responsibly recycled'], icon: 'second-life', iconSize: 'h-[23px] w-6 max-[768px]:h-[19px] max-[768px]:w-5' },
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
      { label: 'Safe & responsible', description: 'Data wiping included where applicable (hazardous battery items are exempt), with no eco-points earned', icon: 'guest-safety' },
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
}

function LandingIcon({ icon, mobile, className = '' }: { icon: string; mobile: string; className?: string }) {
  return (
    <picture className={`block shrink-0 ${className}`}>
      <source media="(width < 768px)" srcSet={`${landingAssets}${mobile}.svg`} />
      <img className="block size-full object-contain" src={`${landingAssets}${icon}.svg`} alt="" />
    </picture>
  )
}

function DropOffOption({ option, recommended = false, onChoose }: {
  option: typeof dropOffOptions[keyof typeof dropOffOptions]
  recommended?: boolean
  onChoose: () => void
}) {
  return (
    <article className={`relative min-w-0 rounded-[14px] border-2 px-4 pt-5 pb-[18px] font-[inherit] text-[#202830] shadow-[0_3px_3px_rgba(13,23,28,0.09)] motion-safe:transition-opacity motion-safe:active:opacity-90 max-[768px]:rounded-[12px] ${
      recommended
        ? 'border-[#7FB2B0] bg-[#E0EEFA] max-[768px]:min-h-[250px]'
        : 'border-transparent bg-white max-[768px]:min-h-[258px]'
    }`}>
      {recommended && (
        <span className="absolute -top-px right-[10px] inline-flex min-h-8 -translate-y-1/2 items-center whitespace-nowrap rounded-full bg-[#327F86] px-4 font-[inherit] text-[14px] leading-5 font-bold text-white max-[768px]:min-h-7 max-[768px]:px-3.5 max-[768px]:text-[12px]">
          Recommended
        </span>
      )}
      <h3 className="m-0 text-[20px] leading-[23px] font-normal tracking-normal text-[#202830] min-[768px]:max-[950px]:text-[15px] max-[768px]:text-[16px]">
        <button
          type="button"
          className={`flex min-h-12 w-full cursor-pointer items-center gap-[10px] border-0 bg-transparent p-0 text-left text-inherit after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:outline-[3px] focus-visible:after:outline-[#1479D6] max-[768px]:after:rounded-[12px] ${
            recommended ? 'max-[350px]:gap-1' : ''
          }`}
          onClick={onChoose}
        >
          <LandingIcon icon={option.icon} mobile={`${option.icon}-mobile`} className="size-[37px] max-[768px]:size-8" />
          <span className="min-w-0 whitespace-normal">
            <strong>{option.title}</strong>{' '}
            <span>{option.access}</span>
            <span className="block text-sm font-bold text-[#104C92] underline underline-offset-4">
              {option.action}
            </span>
          </span>
        </button>
      </h3>
      <ul className="m-0 mt-3 grid list-none gap-[9px] p-0 text-[15px] leading-[21px] max-[768px]:text-[14px]">
        {option.features.map(({ label, description, icon }) => (
          <li className="flex items-start gap-2" key={label}>
            <LandingIcon icon={icon} mobile={option.mobileBullet} className="mt-[3px] size-4" />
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
    answer: 'Sign in, declare your device for a drop-off slot, and our collector will attach a plain-text APC-XXXXXX tag at Atrium Booth A so you can follow its progress.',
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

const boothDays:Record<string,string[]>={A:['Mon','Wed','Fri']}

function getCampusWeekday(now: number) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Asia/Kuala_Lumpur' }).format(now)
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
  const previewSkeleton = useSkeletonPreview()
  const today = getCampusWeekday(useAuthoritativeNow())

  if (previewSkeleton) return <LandingPageSkeleton />

  return (
    <main className="flex-1">
      <section className="bg-[linear-gradient(180deg,#24282F_0%,#343D4D_33.333%,#126AC2_66.667%,#168CE4_100%)] text-[#fff]">
        <div className="max-w-[1440px] mx-auto min-h-[490px] py-[25px] px-16 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-5 max-[1100px]:px-8 max-[768px]:flex max-[768px]:flex-col max-[768px]:items-stretch max-[768px]:min-h-[493px] max-[768px]:pt-[27px] max-[768px]:px-6 max-[768px]:pb-9 max-[768px]:gap-3">
          <div>
            <p className="text-[#D5E5F7] text-[14px] font-bold m-0 mb-[26px] max-[768px]:text-[11px] max-[768px]:mb-[22px]">
              APU SUSTAINABILITY INITIATIVE
            </p>
            <h1 className="text-[#FFFFFF] font-['Playfair_Display',Georgia,serif] font-normal text-[clamp(40px,4.6vw,66px)] leading-[1.24] m-0 mb-[26px] tracking-[-0.02em] max-[768px]:text-[35px] max-[768px]:leading-[1.32] max-[768px]:mb-[14px] max-[350px]:text-[30px]">
              Drop it. Track it.
              <span className="block text-[#E0EDFF] text-[0.925em] max-[768px]:text-[32px] max-[350px]:text-[27px]">
                Give it a second life.
              </span>
            </h1>
            <p className="max-w-[625px] text-white text-[19px] leading-[1.55] m-0 max-[768px]:text-[14px] max-[768px]:leading-[1.5]">
              Hand in old devices at a campus booth and follow each one from drop-off to reuse,
              repair or recycling.
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-7 max-[768px]:hidden">
              <a className={`${btnBase} ${btnOutline} ${darkLinkInteractive} rounded-full no-underline`} href="#booth-slots">
                View Booth Slots
              </a>
              <button className={`${btnBase} ${darkInteractive} rounded-full border border-[#104C92] bg-[#104C92] text-white hover:bg-[#0C3E79]`} onClick={onCreateAccount}>
                Create Account
              </button>
            </div>
          </div>
          <img
            className="w-[min(100%,440px)] aspect-square object-contain justify-self-end max-[768px]:w-[min(222px,34svh)] max-[768px]:h-auto max-[768px]:self-center max-[768px]:max-w-full"
            src={`${import.meta.env.BASE_URL}images/login-retro.png`}
            alt="Floating vintage computer and electronic components"
          />
          <div className="hidden max-[768px]:flex max-[768px]:w-full gap-2">
            <button className={`${btnBase} ${darkInteractive} flex-1 rounded-[9px] bg-[#104C92] text-white`} onClick={onLogin}>
              Sign in
            </button>
            <button className={`${btnBase} ${darkInteractive} flex-1 rounded-[9px] bg-[#E0EDFF] text-[#104C92]`} onClick={onJoinQueue}>
              Join Queue
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto flex flex-col gap-6 pt-[28px] px-16 pb-12 max-[1100px]:px-8 max-[768px]:px-6 max-[768px]:pb-9">
        <section id="how-it-works" className="scroll-mt-[92px] text-center">
          <h2 className={landingHeading}>How APCycle works</h2>
          <p className={`${landingIntro} mt-[2px] max-[768px]:mt-1`}>From drop-off to a second life.</p>
          <div className="mt-[29px] grid grid-cols-4 gap-4 max-[768px]:mt-[30px] max-[768px]:grid-cols-2 max-[768px]:gap-y-[30px]">
            {steps.map(({ label, description, icon, iconSize }) => (
              <article
                className="relative min-h-[142px] rounded-[13px] bg-white px-[10px] pt-[45px] pb-3 shadow-[0_6.5px_8.7px_rgba(10,20,28,0.1)] max-[768px]:min-h-[124px] max-[768px]:rounded-[6px] max-[768px]:pt-[31px] max-[768px]:shadow-[0_3px_4px_rgba(10,20,28,0.1)]"
                key={label}
              >
                <span className="absolute -top-4 left-1/2 grid size-12 -translate-x-1/2 place-items-center rounded-full bg-[#0D2B40] shadow-[0_2px_4px_rgba(0,0,0,0.12)] max-[768px]:size-10">
                  <LandingIcon icon={icon} mobile={`${icon}-mobile`} className={iconSize} />
                </span>
                <h3 className="m-0 text-[18px] leading-[27px] tracking-normal text-[#202830] max-[768px]:text-[14px] max-[768px]:leading-[22px]">{label}</h3>
                <p className="m-0 text-[14px] leading-[30px] max-[768px]:mt-1 max-[768px]:text-[12px] max-[768px]:leading-4">
                  {description.map((line, index) => (
                    <span className="min-[1200px]:block" key={line}>{index > 0 ? ' ' : ''}{line}</span>
                  ))}
                </p>
              </article>
            ))}
          </div>
        </section>

        {import.meta.env.VITE_DATA_MODE !== 'api' && mockMode && (
          <section className="min-h-[124px] bg-[#343D4D] rounded-[12px] text-center py-6 px-4 text-[#fff] max-[768px]:min-h-[100px] max-[768px]:py-5 max-[768px]:px-2" aria-label="Sample demonstration impact">
            <div className="grid grid-cols-3 items-center gap-[6px] max-[768px]:gap-[3px]">
              {stats.map(([value, label]) => (
                <div key={label}>
                  <strong className="block text-[30px] leading-[1.3] max-[768px]:text-[19px] max-[360px]:flex max-[360px]:min-h-[2.6em] max-[360px]:items-end max-[360px]:justify-center max-[350px]:text-[17px]">{value}</strong>
                  <span className="block text-[#D5E5F7] text-[14px] mt-[5px] max-[768px]:text-[11px] max-[350px]:text-[10px]">{label}</span>
                </div>
              ))}
            </div>
            <p className="m-0 mt-3 text-[11px] text-[#CBD5E1]">
              Sample demonstration figures shown in mock mode only.
            </p>
          </section>
        )}

        <section id="drop-off" className={`scroll-mt-[92px] ${sectionAccent}`}>
          <div className="text-center">
            <h2 className={landingHeading}>Choose how you drop off</h2>
            <p className={`${landingIntro} mx-auto mt-[5px] max-w-[68ch] max-[768px]:mt-2`}>
              Walk in during scheduled booth hours as a guest, or sign in with your campus account for priority access and rewards.
            </p>
          </div>
          <div className="mt-[22px] grid grid-cols-2 gap-6 max-[768px]:mt-[18px] max-[768px]:grid-cols-1 max-[768px]:gap-[14px]">
            <DropOffOption option={dropOffOptions.guest} onChoose={onJoinQueue} />
            <DropOffOption option={dropOffOptions.campus} recommended onChoose={onCreateAccount} />
          </div>
        </section>

        <section id="booth-slots" className={`scroll-mt-[92px] ${sectionAccent}`}>
          <div className="text-center max-[768px]:text-left">
            <h2 className={landingHeading}>Campus collection booth</h2>
            <p className={`${landingIntro} mt-[2px] max-[768px]:mt-[3px]`}>Scheduled hours at Level 3 Atrium. Check booth status or Live Queue for real-time availability.</p>
          </div>
          <ul className="m-0 mt-4 list-none rounded-[22px] bg-white p-0 shadow-[0_4px_13px_rgba(14,32,48,0.1)] max-[768px]:grid max-[768px]:gap-[10px] max-[768px]:rounded-none max-[768px]:bg-transparent max-[768px]:shadow-none">
            {booths.map(b => {
              const isScheduledToday = boothDays[b.id]?.includes(today) ?? false
              const icons = boothIcons[b.id]
              return (
                <li
                  className={`relative grid min-h-16 grid-cols-[28%_32%_minmax(0,1fr)_132px] items-center pl-6 pr-[32px] not-last:after:absolute not-last:after:inset-x-5 not-last:after:bottom-0 not-last:after:h-px not-last:after:bg-[#E5E7EB] max-[1050px]:grid-cols-[27%_30%_minmax(0,1fr)_116px] max-[1050px]:px-4 max-[768px]:min-h-[109px] max-[768px]:grid-cols-[minmax(0,1fr)_auto] max-[768px]:gap-x-2 max-[768px]:gap-y-[6px] max-[768px]:rounded-[10px] max-[768px]:bg-white max-[768px]:p-4 max-[768px]:after:hidden ${
                    isScheduledToday ? 'before:absolute before:inset-y-[10px] before:left-0 before:w-[3px] before:bg-[#1479D6] max-[768px]:before:hidden' : ''
                  }`}
                  key={b.id}
                >
                  <h3 className="m-0 min-w-0 pr-2 text-[16px] leading-[23px] tracking-normal text-[#202830] [overflow-wrap:anywhere]">{b.name}</h3>
                  <span className="flex min-w-0 items-center gap-2 pr-2 text-[14px] leading-[18px] [overflow-wrap:anywhere] max-[768px]:col-span-2 max-[768px]:mt-[6px] max-[768px]:text-[12px]">
                    <LandingIcon className="size-[13px] max-[768px]:size-4" icon={icons.location} mobile="booth-location-mobile" />
                    {b.location}
                  </span>
                  <span className="flex min-w-0 items-center gap-2 pr-2 text-[14px] leading-[18px] [overflow-wrap:anywhere] max-[768px]:col-span-2 max-[768px]:text-[12px]">
                    <LandingIcon className="size-[13px] max-[768px]:size-4" icon={icons.schedule} mobile="booth-schedule-mobile" />
                    {b.days} {b.hours}
                  </span>
                  <span className={`inline-flex h-[26px] items-center justify-center whitespace-nowrap rounded-[5px] px-2 text-[12px] font-semibold max-[768px]:col-start-2 max-[768px]:row-start-1 max-[768px]:h-[21px] max-[768px]:rounded-[6px] max-[768px]:px-[6px] max-[768px]:text-[11px] max-[768px]:font-normal ${
                    isScheduledToday ? 'bg-[#E0EDFF] text-[#104C92]' : 'bg-[#E9E9E9] text-[#202830]'
                  }`}>
                    {isScheduledToday ? 'Scheduled today' : 'No shift today'}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section id="faqs" className={`scroll-mt-[92px] ${sectionAccent}`}>
          <h2 className={`${sectionTitleClass} text-center`}>Frequently Asked Questions</h2>
          <p className={`${subtitleClass} text-center max-[768px]:mb-5`}>A few helpful details before you drop off.</p>
          <div className="flex flex-col gap-[10px]">
            {faqItems.map(({ question, answer }, i) => (
              <details className="group border border-[#C9D5E2] rounded-[10px] bg-white px-4" key={question} open={openFaq === i}>
                <summary
                  className="min-h-[54px] cursor-pointer list-none flex items-center justify-between gap-4 text-[15px] font-semibold text-[#202830] hover:bg-slate-50 active:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#104C92] [&::-webkit-details-marker]:hidden"
                  onClick={event => {
                    event.preventDefault()
                    setOpenFaq(current => current === i ? null : i)
                  }}
                >
                  {question}<span aria-hidden="true" className="text-[#104C92] text-[20px]">{openFaq === i ? '−' : '+'}</span>
                </summary>
                {openFaq === i && <p className="max-w-[68ch] text-[#536474] text-[14px] leading-[1.5] mt-0 mb-4 pr-6">{answer}</p>}
              </details>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
