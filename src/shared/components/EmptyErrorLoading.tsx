import { SkeletonCard, SkeletonRegion, SkeletonText } from './skeletons/SkeletonPrimitives'

export function Loading({ label = 'Loading…' }: { label?: string } = {}) {
  return (
    <SkeletonRegion label={label} className="m-6">
      <SkeletonCard header className="p-5">
        <SkeletonText lines={3} lineClassName="h-3.5" gapClassName="gap-3" lastLineWidth="58%" />
      </SkeletonCard>
    </SkeletonRegion>
  )
}
export function Failure({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="m-5 rounded-xl bg-red-50 p-5 text-red-800">
      {message}{' '}
      <button className="border-0 bg-transparent underline" onClick={retry}>
        Try again
      </button>
    </div>
  )
}
