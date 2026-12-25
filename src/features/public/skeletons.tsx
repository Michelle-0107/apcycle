import {
  SkeletonBadge,
  SkeletonBlock,
  SkeletonButton,
  SkeletonCircle,
  SkeletonRegion,
} from '@/shared/components/skeletons'

const sectionAccent =
  'before:mx-auto before:mb-6 before:block before:h-[3px] before:w-full before:max-w-[1152px] before:rounded-full before:bg-[#231F66] max-[768px]:before:max-w-[200px]'

export function LandingPageSkeleton() {
  return (
    <SkeletonRegion label="Loading APCycle home page…" className="flex-1">
      <main aria-hidden="true" className="flex-1">
        {/* Hero section — exact 490px desktop / 536px mobile match */}
        <section className="bg-[linear-gradient(180deg,#24282F_0%,#343D4D_33.333%,#126AC2_66.667%,#168CE4_100%)] text-[#fff]">
          <div className="max-w-[1440px] mx-auto min-h-[490px] py-[25px] px-16 grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-center gap-5 max-[1100px]:px-8 max-[768px]:flex max-[768px]:flex-col max-[768px]:items-stretch max-[768px]:min-h-[493px] max-[768px]:pt-[27px] max-[768px]:px-6 max-[768px]:pb-9 max-[768px]:gap-3">
            <div>
              {/* Eyebrow: h=21px, mb=26px (mobile h=17px, mb=22px) */}
              <div className="mb-[26px] flex h-[21px] items-center max-[768px]:mb-[22px] max-[768px]:h-[17px]">
                <SkeletonBlock
                  tone="dark"
                  className="h-3.5 w-[236px] max-w-full rounded-[4px] max-[768px]:h-3 max-[768px]:w-[188px]"
                />
              </div>

              {/* H1: 2 lines, exact 158px desktop / 89px mobile, mb=26px / 14px */}
              <div className="mb-[26px] flex flex-col justify-between h-[158px] py-2 max-[768px]:mb-[14px] max-[768px]:h-[89px] max-[768px]:py-1">
                <SkeletonBlock
                  tone="dark"
                  className="h-[58px] w-[62%] rounded-[8px] max-[768px]:h-[34px] max-[768px]:w-[76%]"
                />
                <SkeletonBlock
                  tone="dark"
                  className="h-[54px] w-[74%] rounded-[8px] max-[768px]:h-[30px] max-[768px]:w-[86%]"
                />
              </div>

              {/* Subtitle: exact 59px desktop / 42px mobile (2 lines) */}
              <div className="flex h-[59px] max-w-[625px] flex-col justify-center gap-2.5 max-[768px]:h-[42px] max-[768px]:gap-1.5">
                <SkeletonBlock tone="dark" className="h-[18px] w-full rounded-[4px] max-[768px]:h-3.5" />
                <SkeletonBlock tone="dark" className="h-[18px] w-[54%] rounded-[4px] max-[768px]:h-3.5 max-[768px]:w-[68%]" />
              </div>

              {/* Desktop CTAs: exact min-h-11 (44px) */}
              <div className="mt-7 flex flex-wrap items-center gap-3 max-[768px]:hidden">
                <SkeletonButton tone="dark" pill size="md" className="h-11 w-[158px]" />
                <SkeletonButton tone="dark" pill size="md" className="h-11 w-[146px]" />
              </div>
            </div>

            <SkeletonBlock
              tone="dark"
              className="w-[min(100%,440px)] aspect-square justify-self-end rounded-[24px] max-[768px]:w-[min(222px,34svh)] max-[768px]:self-center max-[768px]:max-w-full"
            />

            {/* Mobile CTAs: exact h-11 (44px) */}
            <div className="hidden max-[768px]:flex max-[768px]:w-full gap-2">
              <SkeletonButton tone="dark" size="md" className="h-11 flex-1 rounded-[9px]" />
              <SkeletonButton tone="dark" size="md" className="h-11 flex-1 rounded-[9px]" />
            </div>
          </div>
        </section>

        {/* Main sections container */}
        <div className="max-w-[1440px] mx-auto flex flex-col gap-6 pt-[28px] px-16 pb-12 max-[1100px]:px-8 max-[768px]:px-6 max-[768px]:pb-9">
          {/* How APCycle works — exact 237px desktop / 364px mobile */}
          <section className="text-center">
            <div className="flex h-[40px] items-center justify-center max-[768px]:h-[31px]">
              <SkeletonBlock className="h-[30px] w-72 max-w-[80%] rounded-[6px] max-[768px]:h-6 max-[768px]:w-56" />
            </div>
            <div className="mt-[2px] flex h-[22px] items-center justify-center max-[768px]:mt-1 max-[768px]:h-[21px]">
              <SkeletonBlock className="h-3.5 w-52 max-w-[65%] rounded-[4px]" />
            </div>
            <div className="mt-[29px] grid grid-cols-4 gap-4 max-[768px]:mt-[30px] max-[768px]:grid-cols-2 max-[768px]:gap-y-[30px]">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="relative flex min-h-[144px] flex-col items-center rounded-[13px] bg-white px-[10px] pt-[45px] pb-3 shadow-[0_6.5px_8.7px_rgba(10,20,28,0.1)] max-[768px]:min-h-[124px] max-[768px]:rounded-[6px] max-[768px]:pt-[31px] max-[768px]:shadow-[0_3px_4px_rgba(10,20,28,0.1)]"
                >
                  <SkeletonCircle
                    size={48}
                    className="absolute -top-4 left-1/2 -translate-x-1/2 border-4 border-solid border-[#F2F6FB] max-[768px]:!size-10"
                  />
                  <div className="flex h-[27px] items-center justify-center max-[768px]:h-[22px]">
                    <SkeletonBlock className="h-[18px] w-24 rounded-[4px] max-[768px]:h-3.5 max-[768px]:w-20" />
                  </div>
                  <div className="flex h-[60px] w-full max-w-[180px] flex-col items-center justify-center gap-3 max-[768px]:mt-1 max-[768px]:h-[32px] max-[768px]:gap-1.5">
                    <SkeletonBlock className="h-3.5 w-[84%] rounded-[4px] max-[768px]:h-3" />
                    {i < 3 && (
                      <SkeletonBlock className="h-3.5 w-[72%] rounded-[4px] max-[768px]:h-3" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Environmental impact dark stats banner — exact 124px desktop / 100px mobile */}
          <section className="min-h-[124px] bg-[#343D4D] rounded-[12px] grid grid-cols-3 items-center text-center py-6 px-2 text-[#fff] gap-[6px] max-[768px]:min-h-[100px] max-[768px]:py-5 max-[768px]:px-1 max-[768px]:gap-[3px]">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center">
                <div className="flex h-[39px] w-full items-center justify-center max-[768px]:h-[25px]">
                  <SkeletonBlock
                    tone="dark"
                    className="h-7 w-28 max-w-[80%] rounded-[6px] max-[768px]:h-5 max-[768px]:w-16"
                  />
                </div>
                <div className="mt-[5px] flex h-[21px] w-full items-center justify-center max-[768px]:h-[16px]">
                  <SkeletonBlock
                    tone="dark"
                    className="h-3.5 w-24 max-w-[75%] rounded-[4px] max-[768px]:h-2.5 max-[768px]:w-14"
                  />
                </div>
              </div>
            ))}
          </section>

          {/* Choose how you drop off — exact 320px desktop / 657px mobile */}
          <section className={sectionAccent}>
            <div className="flex flex-col items-center text-center">
              <div className="flex h-[40px] w-full items-center justify-center max-[768px]:h-[31px]">
                <SkeletonBlock className="h-[30px] w-80 max-w-[85%] rounded-[6px] max-[768px]:h-6 max-[768px]:w-60" />
              </div>
              <div className="mt-[5px] flex h-[22px] w-full items-center justify-center max-[768px]:mt-2 max-[768px]:h-[42px] max-[768px]:flex-col max-[768px]:gap-1.5">
                <SkeletonBlock className="h-3.5 w-[500px] max-w-[92%] rounded-[4px]" />
                <SkeletonBlock className="hidden h-3.5 w-[72%] rounded-[4px] max-[768px]:block" />
              </div>
            </div>
            <div className="mt-[22px] grid grid-cols-2 gap-6 max-[768px]:mt-[18px] max-[768px]:grid-cols-1 max-[768px]:gap-[14px]">
              {[false, true].map((recommended, idx) => {
                const tone = recommended ? 'blue' : 'light'
                return (
                  <div
                    key={idx}
                    className={`relative min-w-0 rounded-[14px] border-2 border-solid px-4 pt-5 pb-[18px] shadow-[0_3px_3px_rgba(13,23,28,0.09)] max-[768px]:rounded-[12px] ${
                      recommended
                        ? 'border-[#7FB2B0] bg-[#E0EEFA] max-[768px]:min-h-[250px]'
                        : 'border-transparent bg-white max-[768px]:min-h-[258px]'
                    }`}
                  >
                    {recommended && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-px right-[10px] inline-flex h-8 w-[132px] -translate-y-1/2 rounded-full bg-[#327F86]/35 max-[768px]:h-7 max-[768px]:w-[112px]"
                      />
                    )}
                    {/* Card heading + link */}
                    <div className="flex min-h-12 items-center gap-[10px]">
                      <SkeletonBlock
                        tone={tone}
                        className="size-[37px] rounded-[8px] max-[768px]:size-8"
                      />
                      <div className="flex flex-1 flex-col gap-1.5">
                        <SkeletonBlock
                          tone={tone}
                          className="h-[19px] w-56 max-w-[85%] rounded-[4px] max-[768px]:h-4"
                        />
                        <SkeletonBlock
                          tone={tone}
                          className="h-3.5 w-28 max-w-[55%] rounded-[4px]"
                        />
                      </div>
                    </div>
                    {/* 3 feature bullet rows matching real wrapping on desktop & <768px */}
                    <div className="mt-3 grid gap-[9px]">
                      {Array.from({ length: 3 }).map((_, f) => {
                        const twoLinesDesktop = !recommended && f === 2
                        return (
                          <div key={f} className="flex items-start gap-2">
                            <SkeletonBlock
                              tone={tone}
                              className="mt-[3px] size-4 rounded-[4px]"
                            />
                            <div className="flex flex-1 flex-col gap-1.5 py-[2px]">
                              <SkeletonBlock
                                tone={tone}
                                className="h-4 rounded-[4px] max-[768px]:h-3.5"
                                style={{ width: f === 0 ? '82%' : f === 1 ? '92%' : '96%' }}
                              />
                              <SkeletonBlock
                                tone={tone}
                                className={`h-4 rounded-[4px] max-[768px]:h-3.5 ${
                                  twoLinesDesktop ? 'block w-[32%] max-[768px]:w-[68%]' : 'hidden max-[768px]:block max-[768px]:w-[62%]'
                                }`}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Campus collection booth — exact 171px desktop / 207px mobile */}
          <section className={sectionAccent}>
            <div className="flex flex-col items-center max-[768px]:items-start">
              <div className="flex h-[40px] w-full items-center justify-center max-[768px]:h-[31px] max-[768px]:justify-start">
                <SkeletonBlock className="h-[30px] w-72 max-w-[85%] rounded-[6px] max-[768px]:h-6 max-[768px]:w-56" />
              </div>
              <div className="mt-[2px] flex h-[22px] w-full items-center justify-center max-[768px]:mt-[3px] max-[768px]:h-[21px] max-[768px]:justify-start">
                <SkeletonBlock className="h-3.5 w-64 max-w-[80%] rounded-[4px]" />
              </div>
            </div>
            <div className="mt-4 rounded-[22px] bg-white shadow-[0_4px_13px_rgba(14,32,48,0.1)] max-[768px]:rounded-[10px]">
              <div className="grid min-h-16 grid-cols-[28%_32%_minmax(0,1fr)_100px] items-center pl-6 pr-[42px] max-[1050px]:grid-cols-[27%_30%_minmax(0,1fr)_82px] max-[1050px]:px-4 max-[768px]:min-h-[109px] max-[768px]:grid-cols-[minmax(0,1fr)_auto] max-[768px]:gap-x-2 max-[768px]:gap-y-[6px] max-[768px]:p-4">
                <SkeletonBlock className="h-4 w-36 max-w-full rounded-[4px]" />
                <div className="flex items-center gap-2 max-[768px]:col-span-2 max-[768px]:mt-[6px]">
                  <SkeletonBlock className="size-[13px] rounded-[3px] max-[768px]:size-4" />
                  <SkeletonBlock className="h-3.5 w-32 max-w-full rounded-[4px]" />
                </div>
                <div className="flex items-center gap-2 max-[768px]:col-span-2">
                  <SkeletonBlock className="size-[13px] rounded-[3px] max-[768px]:size-4" />
                  <SkeletonBlock className="h-3.5 w-56 max-w-full rounded-[4px]" />
                </div>
                <SkeletonBlock className="h-[26px] w-[100px] rounded-[5px] max-[1050px]:w-[82px] max-[768px]:col-start-2 max-[768px]:row-start-1 max-[768px]:h-[21px] max-[768px]:w-20 max-[768px]:rounded-[6px]" />
              </div>
            </div>
          </section>

          {/* FAQs accordion rows — exact 441px desktop / 425px mobile */}
          <section className={sectionAccent}>
            <div className="flex h-[39px] items-center justify-center mb-3 max-[768px]:h-[29px] max-[768px]:mb-2">
              <SkeletonBlock className="h-[28px] w-80 max-w-[85%] rounded-[6px] max-[768px]:h-[22px] max-[768px]:w-64" />
            </div>
            <div className="flex h-[21px] items-center justify-center mb-[22px] max-[768px]:mb-5">
              <SkeletonBlock className="h-3.5 w-60 max-w-[75%] rounded-[4px]" />
            </div>
            <div className="flex flex-col gap-[10px]">
              {['22%', '30%', '26%', '18%', '32%'].map((width, i) => (
                <div
                  key={i}
                  className="flex min-h-[56px] items-center justify-between gap-4 rounded-[10px] border border-solid border-[#C9D5E2] bg-white px-4"
                >
                  <SkeletonBlock
                    className="h-4 rounded-[4px] max-[768px]:max-w-[82%]"
                    style={{ width: `max(220px, ${width})` }}
                  />
                  <SkeletonBlock className="size-4 rounded-[4px]" />
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </SkeletonRegion>
  )
}

export function GuestQueueTicketSkeleton({ embedded = false }: { embedded?: boolean }) {
  const inner = (
    <div aria-hidden="true" className="grid w-full justify-items-center gap-5">
      <div className="flex flex-col items-center gap-2">
        <SkeletonBlock className="h-3.5 w-36 rounded-[4px]" />
        <SkeletonBlock className="h-12 w-32 rounded-[8px]" />
      </div>
      <SkeletonBadge className="h-6 w-24" />
      <div className="w-full space-y-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-solid border-emerald-200 bg-emerald-50/70 p-2.5">
            <SkeletonBlock className="h-2.5 w-16 rounded-[3px]" />
            <SkeletonBlock className="h-6 w-12 rounded-[5px]" />
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-solid border-slate-200 bg-slate-50 p-2.5">
            <SkeletonBlock className="h-2.5 w-12 rounded-[3px]" />
            <SkeletonBlock className="h-6 w-12 rounded-[5px]" />
          </div>
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-solid border-blue-200 bg-blue-50/70 p-2.5">
            <SkeletonBlock className="h-2.5 w-14 rounded-[3px]" />
            <SkeletonBlock className="h-6 w-10 rounded-[5px]" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-solid border-slate-200 bg-white px-3 py-2">
          <SkeletonBlock className="h-3.5 w-12 rounded-[3px]" />
          <SkeletonBlock className="h-5 w-12 rounded-[4px]" />
          <SkeletonBlock className="h-5 w-12 rounded-[4px]" />
          <SkeletonBlock className="h-5 w-12 rounded-[4px]" />
        </div>
      </div>
      <SkeletonBlock className="h-3.5 w-64 max-w-full rounded-[4px]" />
      <SkeletonButton size="sm" className="h-9 w-44" />
      <SkeletonButton size="sm" className="h-9 w-24" />
    </div>
  )

  if (embedded) {
    return (
      <SkeletonRegion label="Loading queue ticket…" className="w-full">
        {inner}
      </SkeletonRegion>
    )
  }

  return (
    <SkeletonRegion label="Loading queue ticket…" className="mx-auto w-full max-w-lg grow p-6 space-y-4">
      <section
        aria-hidden="true"
        className="min-w-0 rounded-lg border border-solid border-slate-200 bg-white p-5 shadow-xs max-[460px]:p-4"
      >
        <div className="mb-4 flex items-center justify-between">
          <SkeletonBlock className="h-5 w-36 rounded-[5px]" />
        </div>
        {inner}
      </section>
    </SkeletonRegion>
  )
}

export function GuestScannerSkeleton() {
  return (
    <SkeletonRegion label="Loading guest check-in…" className="mx-auto w-full max-w-lg grow p-6">
      <section
        aria-hidden="true"
        className="min-w-0 rounded-lg border border-solid border-slate-200 bg-white p-5 shadow-xs max-[460px]:p-4"
      >
        <div className="mb-4 flex h-[23px] items-center">
          <SkeletonBlock className="h-4 w-32 rounded-[5px]" />
        </div>
        <div className="grid min-w-0 gap-4">
          {/* Matches real 2-line <p> with browser default 16px margin-bottom */}
          <div className="mb-4 flex flex-col justify-center gap-2 py-0.5">
            <SkeletonBlock className="h-4 w-full rounded-[4px]" />
            <SkeletonBlock className="h-4 w-[52%] rounded-[4px]" />
          </div>
          <div className="grid gap-2">
            <div className="grid gap-1.5">
              <div className="flex h-4 items-center">
                <SkeletonBlock className="h-3 w-40 rounded-[4px]" />
              </div>
              <SkeletonBlock className="h-10 w-full rounded-lg" />
            </div>
            <SkeletonButton full size="sm" className="h-[38px]" />
          </div>
          <SkeletonButton full size="sm" className="h-[38px]" />
          <SkeletonButton full size="sm" className="h-[38px]" />
        </div>
      </section>
    </SkeletonRegion>
  )
}
