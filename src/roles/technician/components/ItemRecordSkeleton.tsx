import { Card } from '@/shared/components/Card'

const SKELETON_WAVE =
  'bg-[linear-gradient(90deg,#edf0ee_25%,#f7f8f7_50%,#edf0ee_75%)] bg-[length:200%_100%] rounded-[7px] animate-[skeleton-wave_1.4s_infinite]'

export function ItemRecordSkeleton() {
  return (
    <div>
      <div className={`${SKELETON_WAVE} w-[105px] h-[15px] mb-[22px]`} />
      <div className={`${SKELETON_WAVE} w-[280px] h-[35px] mb-[22px]`} />
      <div className="assessment-layout grid grid-cols-[minmax(300px,0.72fr)_minmax(540px,1.28fr)] max-[1120px]:grid-cols-1 gap-[18px] items-start">
        <Card className="p-5">
          <div className={`${SKELETON_WAVE} h-[85px] mb-[19px]`} />
          <div className={`${SKELETON_WAVE} w-[90%] h-[13px] my-3`} />
          <div className={`${SKELETON_WAVE} w-[55%] h-[13px] my-3`} />
          <div className={`${SKELETON_WAVE} h-[160px] mt-5`} />
        </Card>
        <Card className="p-5">
          <div className={`${SKELETON_WAVE} h-[85px] mb-[19px]`} />
          <div className={`${SKELETON_WAVE} w-[90%] h-[13px] my-3`} />
          <div className={`${SKELETON_WAVE} w-[90%] h-[13px] my-3`} />
          <div className={`${SKELETON_WAVE} h-[160px] mt-5`} />
        </Card>
      </div>
    </div>
  )
}
