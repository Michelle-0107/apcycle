import { useState } from 'react'
import { PackageCheck, QrCode, Recycle, ShieldCheck } from 'lucide-react'
import { booths } from './booths'
import { sectionTitleClass, subtitleClass, btnBase, btnOutline } from './classNames'

const steps = [
  { label: 'Registered', description: 'You tag the device with its APCycle QR', Icon: QrCode },
  { label: 'Collected', description: 'A collector receives it at the booth', Icon: PackageCheck },
  { label: 'Assessed', description: 'A technician checks what can be saved', Icon: ShieldCheck },
  { label: 'Second life', description: 'Reused, repaired or responsibly recycled', Icon: Recycle },
]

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

      <div className="max-w-[1440px] mx-auto pt-[38px] px-16 pb-12 max-[1100px]:px-8 max-[767px]:pt-[30px] max-[767px]:px-6 max-[767px]:pb-9">
        <section id="how-it-works" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>How APCycle works</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>From drop-off to a second life.</p>
          <div className="grid grid-cols-4 gap-4 max-[1100px]:grid-cols-2 max-[767px]:grid-cols-2 max-[767px]:gap-[10px]">
            {steps.map(({ label, description, Icon }, i) => (
              <article
                className="border border-[#C9D5E2] bg-[#fff] rounded-[10px] min-h-[126px] py-[14px] px-4 max-[767px]:min-h-[132px] max-[767px]:py-[12px] max-[767px]:px-2 max-[767px]:flex max-[767px]:flex-col max-[767px]:items-center max-[767px]:text-center"
                key={label}
              >
                <span
                  className={`grid place-items-center w-[44px] h-[44px] rounded-full border border-[#92B8DC] mb-[6px] max-[767px]:mb-[7px] ${
                    i === 3 ? 'bg-[#C7E6FF] text-[#345776]' : 'bg-[#383F49] text-[#fff]'
                  }`}
                >
                  <Icon size={20} />
                </span>
                <div>
                  <h3 className="text-[16px] m-0 mb-[5px] max-[767px]:text-[14px] max-[767px]:mb-1">{label}</h3>
                  <p className="text-[#536474] text-[13px] leading-[1.4] m-0 max-[767px]:text-[11px]">
                    {description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="h-[3px] w-full rounded-full bg-[#34305F] my-7 max-[767px]:my-6" aria-hidden="true" />

        <section className="min-h-[108px] bg-[#343D4D] rounded-[12px] grid grid-cols-3 items-center text-center py-4 px-2 text-[#fff] gap-[6px] max-[767px]:min-h-[84px] max-[767px]:py-3 max-[767px]:px-1 max-[767px]:gap-[3px]" aria-label="Environmental impact">
          {stats.map(([value, label]) => (
            <div key={label}>
              <strong className="block text-[30px] leading-[1.3] max-[767px]:text-[19px] max-[350px]:text-[17px]">{value}</strong>
              <span className="block text-[#D5E5F7] text-[14px] mt-[5px] max-[767px]:text-[11px] max-[350px]:text-[10px]">{label}</span>
            </div>
          ))}
        </section>

        <div className="h-[3px] w-full rounded-full bg-[#34305F] my-7 max-[767px]:my-6" aria-hidden="true" />

        <section id="drop-off" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>Choose how you drop off</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>Drop off anytime as a guest, or sign in with your campus account for priority access and rewards.</p>
          <div className="grid grid-cols-2 gap-4 max-[767px]:grid-cols-1 max-[767px]:gap-3">
            <article className="border border-[#C9D5E2] bg-white rounded-[12px] p-5 max-[767px]:p-4">
              <h3 className="text-[18px] m-0 mb-2">Guest</h3>
              <p className="text-[#536474] text-[14px] leading-[1.5] m-0 mb-4">Scan the booth QR code and join the queue without creating an account.</p>
              <button className={`${btnBase} rounded-full border border-[#1479D6] bg-white text-[#104C92]`} onClick={onJoinQueue}>Join as a Guest</button>
            </article>
            <article className="border border-[#C9D5E2] bg-white rounded-[12px] p-5 max-[767px]:p-4">
              <h3 className="text-[18px] m-0 mb-2">Student &amp; Faculty</h3>
              <p className="text-[#536474] text-[14px] leading-[1.5] m-0 mb-4">Sign in to register devices and follow their progress through APCycle.</p>
              <button className={`${btnBase} rounded-full border border-[#104C92] bg-[#104C92] text-white`} onClick={onCreateAccount}>Create Account</button>
            </article>
          </div>
        </section>

        <div className="h-[3px] w-full rounded-full bg-[#34305F] my-7 max-[767px]:my-6" aria-hidden="true" />

        <section id="booth-slots" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>Collection booth slots</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>Check the schedule before you visit.</p>
          <div className="grid grid-cols-4 gap-4 max-[1100px]:grid-cols-2 max-[767px]:grid-cols-1 max-[767px]:gap-[14px]">
            {booths.map(b => {
              const isOpen = boothDays[b.id]?.includes(today) ?? false
              return (
                <article className="min-h-[172px] py-[15px] px-4 border border-[#C9D5E2] rounded-[12px] bg-[#fff]" key={b.id}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[16px] m-0 mb-[5px]">{b.name}</h3>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${isOpen ? 'bg-[#C7EDD9] text-[#10563B]' : 'bg-[#E8EBEF] text-[#5D6874]'}`}>
                      {isOpen ? 'Open Today' : 'Off today'}
                    </span>
                  </div>
                  <p className="text-[#536474] text-[13px] leading-[1.4] m-0">{b.location}</p>
                  <strong className="block text-[13px] mt-4 mb-[6px]">{b.days}</strong>
                  <p className="text-[#536474] text-[13px] leading-[1.4] m-0">{b.hours}</p>
                  <small className="block text-[12px] text-[#536474] mt-[18px]">Check availability at booth</small>
                </article>
              )
            })}
          </div>
        </section>

        <div className="h-[3px] w-full rounded-full bg-[#34305F] my-7 max-[767px]:my-6" aria-hidden="true" />

        <section id="faqs" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>Frequently Asked Questions</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>A few helpful details before you drop off.</p>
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
