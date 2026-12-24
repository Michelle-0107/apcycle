import { Inbox } from 'lucide-react'
export function Empty({ text = 'No records yet.' }: { text?: string }) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-10 text-center text-sm text-slate-500">
      <Inbox size={28} />
      {text}
    </div>
  )
}
export function Loading() {
  return (
    <div role="status" className="m-6 h-36 animate-pulse rounded-xl bg-slate-200 p-5">
      Loading…
    </div>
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
