import type { Metadata } from 'next'
import { DayNightBackground } from '@/app/_components/DayNightBackground'

export const metadata: Metadata = {
  title: 'Account',
  robots: {
    index: false,
    follow: false,
  },
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <DayNightBackground day="/auth-day.png" night="/auth-night.png" tint />

      {children}
    </>
  )
}
