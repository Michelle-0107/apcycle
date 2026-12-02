import { type ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card rounded-[var(--r-panel)] border border-[var(--border)] ${className}`}>{children}</section>
}
