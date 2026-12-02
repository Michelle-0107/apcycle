import { PackageCheck, QrCode, Recycle, ShieldCheck } from 'lucide-react'
import { booths } from './booths'
import { sectionTitleClass, subtitleClass } from './classNames'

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

export function LandingPage() {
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
          </div>
          <img
            className="w-[min(100%,440px)] aspect-square object-contain justify-self-end max-[767px]:w-[222px] max-[767px]:h-[222px] max-[767px]:self-center max-[767px]:max-w-full"
            src={`${import.meta.env.BASE_URL}images/login-retro.png`}
            alt="Floating vintage computer and electronic components"
          />
        </div>
      </section>
      <div className="max-w-[1440px] mx-auto pt-[38px] px-16 pb-12 max-[1100px]:px-8 max-[767px]:pt-[30px] max-[767px]:px-6 max-[767px]:pb-9">
        <section id="how-it-works" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>How APCycle works</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>From drop-off to a second life.</p>
          <div className="grid grid-cols-4 gap-4 max-[1100px]:grid-cols-2 max-[767px]:grid-cols-1 max-[767px]:gap-[10px]">
            {steps.map(({ label, description, Icon }, i) => (
              <article
                className="border border-[#C9D5E2] bg-[#fff] rounded-[10px] min-h-[126px] py-[14px] px-4 max-[767px]:min-h-[66px] max-[767px]:py-[10px] max-[767px]:px-3 max-[767px]:flex max-[767px]:items-center max-[767px]:gap-[14px]"
                key={label}
              >
                <span
                  className={`grid place-items-center w-[44px] h-[44px] rounded-full border border-[#92B8DC] mb-[6px] max-[767px]:flex-[0_0_44px] max-[767px]:m-0 ${
                    i === 3 ? 'bg-[#C7E6FF] text-[#345776]' : 'bg-[#383F49] text-[#fff]'
                  }`}
                >
                  <Icon size={20} />
                </span>
                <div>
                  <h3 className="text-[16px] m-0 mb-[5px] max-[767px]:mb-1">{label}</h3>
                  <p className="text-[#536474] text-[13px] leading-[1.4] m-0 max-[767px]:text-[12px]">
                    {description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section
          className="mt-[22px] mb-10 min-h-[108px] bg-[#343D4D] rounded-[12px] grid grid-cols-3 items-center text-center py-4 px-2 text-[#fff] gap-[6px] max-[767px]:min-h-[84px] max-[767px]:py-3 max-[767px]:px-1 max-[767px]:mt-[26px] max-[767px]:mb-8 max-[767px]:gap-[3px]"
          aria-label="Environmental impact"
        >
          {stats.map(([value, label]) => (
            <div key={label}>
              <strong className="block text-[30px] leading-[1.3] max-[767px]:text-[19px] max-[350px]:text-[17px]">
                {value}
              </strong>
              <span className="block text-[#D5E5F7] text-[14px] mt-[5px] max-[767px]:text-[11px] max-[350px]:text-[10px]">
                {label}
              </span>
            </div>
          ))}
        </section>
        <section id="booth-slots" className="scroll-mt-[92px]">
          <h2 className={sectionTitleClass}>Collection booth slots</h2>
          <p className={`${subtitleClass} max-[767px]:mb-5`}>
            Check the schedule before you visit.
          </p>
          <div className="grid grid-cols-4 gap-4 max-[1100px]:grid-cols-2 max-[767px]:grid-cols-1 max-[767px]:gap-[14px]">
            {booths.map(b => (
              <article
                className="min-h-[172px] py-[15px] px-4 border border-[#C9D5E2] rounded-[12px] bg-[#fff]"
                key={b.id}
              >
                <h3 className="text-[16px] m-0 mb-[5px]">{b.name}</h3>
                <p className="text-[#536474] text-[13px] leading-[1.4] m-0">{b.location}</p>
                <strong className="block text-[13px] mt-4 mb-[6px]">{b.days}</strong>
                <p className="text-[#536474] text-[13px] leading-[1.4] m-0">{b.hours}</p>
                <small className="block text-[12px] text-[#536474] mt-[18px]">
                  Check availability at booth
                </small>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
