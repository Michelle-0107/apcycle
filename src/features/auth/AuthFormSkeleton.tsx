import {
  SkeletonBlock,
  SkeletonButton,
  SkeletonCircle,
  SkeletonRegion,
  SkeletonText,
} from '@/shared/components/skeletons'

type AuthSkeletonVariant =
  | 'login'
  | 'register'
  | 'forgot'
  | 'inbox'
  | 'reset'
  | 'reset-success'
  | 'verify-email'
  | 'activate'

function SkeletonField({
  labelWidth = 'w-28',
  withHint = false,
  compact = false,
}: {
  labelWidth?: string
  withHint?: boolean
  compact?: boolean
}) {
  return (
    <div className="flex flex-col gap-[6px]">
      {/* Exact label line height: 21px for Field.tsx, 16px for compact Controls.tsx label */}
      <div className={`flex items-center ${compact ? 'h-4' : 'h-[21px]'}`}>
        <SkeletonBlock className={`h-3.5 rounded-[4px] ${labelWidth}`} />
      </div>
      <SkeletonBlock
        className={`w-full rounded-[var(--r-control)] ${
          compact ? 'h-10' : 'h-[44px]'
        }`}
      />
      {withHint && (
        <div className="flex h-[19.5px] items-center">
          <SkeletonBlock className="h-3 w-52 max-w-[90%] rounded-[4px]" />
        </div>
      )}
    </div>
  )
}

function SkeletonAuthHeading({
  titleWidth = 'w-48',
  subtitleLines = 1,
  mobileSubtitleLines = 2,
  className = '',
}: {
  titleWidth?: string
  subtitleLines?: 1 | 2
  mobileSubtitleLines?: 1 | 2
  className?: string
}) {
  return (
    <div className={`mb-[15px] max-[900px]:mb-[18px] ${className}`}>
      {/* Matches h2 (32px, lh 1.5 = 48px, mb 8px; mobile 28px = 42px) */}
      <div className="mb-[8px] flex h-[48px] items-center max-[900px]:h-[42px]">
        <SkeletonBlock className={`h-8 max-w-[85%] rounded-[6px] max-[900px]:h-7 ${titleWidth}`} />
      </div>
      {/* Matches p (15px, lh 1.6 = 24px per line) */}
      <div
        className={`flex flex-col justify-center gap-2 ${
          subtitleLines === 2
            ? 'h-[48px]'
            : mobileSubtitleLines === 2
              ? 'h-[24px] max-[767px]:h-[48px]'
              : 'h-[24px]'
        }`}
      >
        <SkeletonBlock className="h-3.5 w-[88%] max-w-full rounded-[4px]" />
        <SkeletonBlock
          className={`h-3.5 rounded-[4px] ${
            subtitleLines === 2
              ? 'block w-[46%]'
              : mobileSubtitleLines === 2
                ? 'hidden max-[767px]:block max-[767px]:w-[58%]'
                : 'hidden'
          }`}
        />
      </div>
    </div>
  )
}

function AuthFormBody({
  variant,
  showDemoAccess = true,
}: {
  variant: AuthSkeletonVariant
  showDemoAccess?: boolean
}) {
  if (variant === 'inbox' || variant === 'reset-success') {
    return (
      <div aria-hidden="true" className="flex flex-col items-center text-center">
        <SkeletonCircle size={62} className="mb-[17px]" />
        <div className="mb-2 flex h-[42px] w-full items-center justify-center">
          <SkeletonBlock className="h-7 w-52 max-w-[85%] rounded-[6px]" />
        </div>
        <div className="mb-[22px] w-full max-w-[400px]">
          <SkeletonText
            lines={2}
            lineClassName="h-4"
            gapClassName="gap-2"
            lastLineWidth="78%"
            className="items-center"
          />
        </div>
        <SkeletonButton full size="lg" className="mb-[18px]" />
        {variant === 'inbox' && (
          <div className="flex h-[21px] items-center justify-center">
            <SkeletonBlock className="h-3.5 w-24 rounded-[4px]" />
          </div>
        )}
      </div>
    )
  }

  if (variant === 'login') {
    return (
      <div aria-hidden="true">
        <SkeletonAuthHeading titleWidth="w-[210px]" subtitleLines={1} mobileSubtitleLines={1} />
        <div className="flex flex-col gap-[18px] max-[900px]:gap-[14px]">
          <SkeletonField labelWidth="w-28" />
          <SkeletonField labelWidth="w-20" />
          <div className="flex h-[21px] items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="size-4 rounded-[4px]" />
              <SkeletonBlock className="h-3.5 w-24 rounded-[4px]" />
            </div>
            <SkeletonBlock className="h-3.5 w-28 rounded-[4px]" />
          </div>
          <SkeletonButton full size="lg" />
        </div>

        {showDemoAccess && (
          <>
            <div className="mt-6 mb-[18px] flex h-[21px] items-center gap-[13px]">
              <span className="h-px flex-1 bg-[#DFE6F0]" />
              <SkeletonBlock className="h-3.5 w-24 rounded-[4px]" />
              <span className="h-px flex-1 bg-[#DFE6F0]" />
            </div>
            <div>
              <div className="mb-2 flex h-[21px] items-center">
                <SkeletonBlock className="h-3.5 w-20 rounded-[4px]" />
              </div>
              <div className="grid grid-cols-4 gap-[7px] max-[900px]:grid-cols-2 max-[900px]:gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-lg border border-solid border-[#DFE6F0] bg-white py-2 max-[900px]:flex-row"
                  >
                    <SkeletonBlock className="size-[17px] rounded-[4px]" />
                    <SkeletonBlock className="h-3 w-14 rounded-[3px]" />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="mt-[22px] flex h-[23px] items-center justify-center max-[900px]:mt-5">
          <SkeletonBlock className="h-3.5 w-64 max-w-[90%] rounded-[4px]" />
        </div>
        <div className="mt-[22px] flex h-[23px] items-center justify-center max-[900px]:mt-5">
          <SkeletonBlock className="h-3.5 w-52 max-w-[80%] rounded-[4px]" />
        </div>
      </div>
    )
  }

  if (variant === 'register') {
    return (
      <div aria-hidden="true">
        <div className="flex h-[21px] items-center">
          <SkeletonBlock className="h-3.5 w-32 rounded-[4px]" />
        </div>
        <SkeletonAuthHeading titleWidth="w-64" subtitleLines={1} mobileSubtitleLines={1} className="mt-[18px]" />
        <div className="grid grid-cols-2 gap-[15px] max-[767px]:flex max-[767px]:flex-col max-[900px]:gap-[14px]">
          <div className="col-span-full">
            <SkeletonField labelWidth="w-20" />
          </div>
          <div className="col-span-full">
            <SkeletonField labelWidth="w-24" withHint />
          </div>
          <div className="col-span-full">
            <SkeletonField labelWidth="w-20" />
            <div className="mt-2 grid h-[21px] grid-cols-[110px_1fr] items-center gap-[10px]">
              <SkeletonBlock className="h-1.5 w-full rounded-full" />
              <SkeletonBlock className="h-3 w-56 max-w-full rounded-[4px]" />
            </div>
          </div>
          <div className="col-span-full">
            <SkeletonField labelWidth="w-32" />
          </div>
          <div className="col-span-full flex h-[21px] items-center gap-[9px]">
            <SkeletonBlock className="size-4 rounded-[4px]" />
            <SkeletonBlock className="h-3.5 w-72 max-w-[88%] rounded-[4px]" />
          </div>
          <div className="col-span-full">
            <SkeletonButton full size="lg" />
          </div>
        </div>
        <div className="mt-[22px] flex h-[23px] items-center justify-center max-[900px]:mt-5">
          <SkeletonBlock className="h-3.5 w-52 max-w-[80%] rounded-[4px]" />
        </div>
      </div>
    )
  }

  if (variant === 'verify-email') {
    return (
      <div aria-hidden="true" className="space-y-4">
        <div className="flex h-[21px] items-center">
          <SkeletonBlock className="h-3.5 w-32 rounded-[4px]" />
        </div>
        <SkeletonAuthHeading titleWidth="w-64" subtitleLines={2} />
        <div className="flex flex-col gap-[18px] max-[900px]:gap-[14px]">
          <SkeletonField labelWidth="w-24" />
          <SkeletonField labelWidth="w-32" />
          <SkeletonButton full size="lg" />
        </div>
        <div className="flex h-[56px] flex-col items-center justify-center gap-2 pt-2">
          <SkeletonBlock className="h-3.5 w-60 max-w-[88%] rounded-[4px]" />
          <SkeletonBlock className="h-3.5 w-44 rounded-[4px]" />
        </div>
      </div>
    )
  }

  if (variant === 'activate') {
    return (
      <div aria-hidden="true" className="grid min-w-0 gap-4">
        <div className="mb-[19.92px] flex h-[36px] items-center">
          <SkeletonBlock className="h-6 w-56 max-w-[85%] rounded-[6px]" />
        </div>
        <SkeletonField compact labelWidth="w-16" />
        <SkeletonField compact labelWidth="w-32" />
        <SkeletonField compact labelWidth="w-28" />
        <SkeletonButton full size="sm" className="h-[38px]" />
        <SkeletonButton full size="sm" className="h-[38px]" />
      </div>
    )
  }

  const isReset = variant === 'reset'
  return (
    <div aria-hidden="true">
      <div className="flex h-[21px] items-center">
        <SkeletonBlock className="h-3.5 w-32 rounded-[4px]" />
      </div>
      <SkeletonAuthHeading
        titleWidth={isReset ? 'w-64' : 'w-[300px]'}
        subtitleLines={1}
        className="mt-[18px]"
      />
      <div className="flex flex-col gap-[18px] max-[900px]:gap-[14px]">
        {isReset ? (
          <>
            <SkeletonField labelWidth="w-24" />
            <SkeletonField labelWidth="w-28" />
            <SkeletonField labelWidth="w-36" />
          </>
        ) : (
          <SkeletonField labelWidth="w-24" />
        )}
        <SkeletonButton full size="lg" />
      </div>
    </div>
  )
}

/**
 * Layout-matched skeleton for Auth screens inside `AuthLayout`.
 * Set `withSplitLayout` to render the full two-column split frame standalone.
 */
export function AuthFormSkeleton({
  variant = 'login',
  showDemoAccess = true,
  withSplitLayout = false,
}: {
  variant?: AuthSkeletonVariant
  showDemoAccess?: boolean
  withSplitLayout?: boolean
}) {
  if (!withSplitLayout) {
    return (
      <SkeletonRegion label="Loading authentication form…">
        <AuthFormBody variant={variant} showDemoAccess={showDemoAccess} />
      </SkeletonRegion>
    )
  }

  return (
    <SkeletonRegion label="Loading authentication page…">
      <main
        aria-hidden="true"
        className="auth-layout grid-cols-[minmax(0,.94fr)_minmax(0,1.06fr)] bg-white max-[900px]:flex max-[900px]:flex-col max-[900px]:min-h-[100dvh]"
      >
        {/* Left Brand/Journey Split Panel — matches AuthLayout retro-blue aesthetic */}
        <aside className="auth-art before:content-none after:hidden bg-[linear-gradient(180deg,#24282F_0%,#343D4D_33.333%,#126AC2_66.667%,#168CE4_100%)] min-w-0 flex min-h-screen py-[35px] px-[clamp(24px,3.3vw,62px)] pb-10 gap-9 max-[900px]:min-h-0 max-[900px]:pt-[17px] max-[900px]:px-6 max-[900px]:pb-[22px] max-[900px]:gap-4 max-[767px]:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <SkeletonBlock tone="dark" className="size-10 rounded-[10px]" />
              <SkeletonBlock tone="dark" className="h-6 w-24 rounded-[5px]" />
            </div>
            <SkeletonBlock tone="dark" className="h-8 w-44 rounded-[6px]" />
          </div>

          <div className="flex flex-1 flex-col justify-center gap-6">
            <div className="flex flex-col gap-3">
              <SkeletonBlock tone="dark" className="h-12 w-[72%] rounded-[8px]" />
              <SkeletonBlock tone="dark" className="h-12 w-[84%] rounded-[8px]" />
            </div>
            <div className="max-w-[520px]">
              <SkeletonText tone="dark" lines={2} lineClassName="h-4" gapClassName="gap-2" />
            </div>
            <div className="space-y-4 w-[60%] max-[900px]:w-full">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-4">
                  <SkeletonCircle tone="dark" size={44} />
                  <div className="flex flex-col gap-1.5">
                    <SkeletonBlock tone="dark" className="h-4 w-28 rounded-[4px]" />
                    <SkeletonBlock tone="dark" className="h-3 w-48 max-w-full rounded-[4px]" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 max-[900px]:grid max-[900px]:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <SkeletonBlock tone="dark" className="h-7 w-20 rounded-[5px]" />
                <SkeletonBlock tone="dark" className="h-3 w-24 rounded-[4px]" />
              </div>
            ))}
          </div>
        </aside>

        {/* Right Form Panel */}
        <section className="auth-content min-h-screen bg-[#F8F9FA] py-10 px-[clamp(24px,5vw,100px)] pb-6 max-[900px]:min-h-0 max-[900px]:py-6 max-[900px]:px-6 max-[767px]:min-h-[100dvh] max-[767px]:justify-start max-[767px]:pt-4">
          <div className="hidden max-[767px]:flex items-center justify-between w-full max-w-[498px] mb-9">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="size-9 rounded-[9px]" />
              <SkeletonBlock className="h-5 w-20 rounded-[4px]" />
            </div>
            <SkeletonBlock className="h-4 w-24 rounded-[4px]" />
          </div>
          <SkeletonBlock className="absolute top-5 right-6 h-4 w-24 rounded-[4px] max-[767px]:hidden" />
          <div
            className={`auth-card ${
              variant === 'register' ? 'auth-card--register w-[min(560px,100%)]' : 'w-[min(498px,100%)]'
            }`}
          >
            <AuthFormBody variant={variant} showDemoAccess={showDemoAccess} />
          </div>
          <div className="mt-[26px] flex items-center justify-center gap-3">
            <SkeletonBlock className="h-3.5 w-44 rounded-[4px]" />
            <SkeletonBlock className="h-3.5 w-12 rounded-[4px]" />
            <SkeletonBlock className="h-3.5 w-10 rounded-[4px]" />
          </div>
        </section>
      </main>
    </SkeletonRegion>
  )
}
