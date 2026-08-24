import { Button } from '@/app/_components/Button'
import { GoBackButton } from '@/app/_components/GoBackButton'
import { DayNightBackground } from '@/app/_components/DayNightBackground'

export default function NotFound() {
  return (
    <div className="page-center">
      <DayNightBackground day="/not-found-day.png" night="/not-found-night.png" tint />

      <div className="not-found-card">
        <h1 className="page-title text-4xl">404</h1>
        <p className="not-found-card__lead">How did you get here?</p>
        <p className="not-found-card__note">This page seems to have vanished from the library.</p>
        <p className="not-found-card__note">Nothing remains here except an old book and a quiet room.</p>

        <div className="mt-6 flex justify-center gap-3">
          <Button variant="filled" href="/">
            Back to Room
          </Button>
          <GoBackButton />
        </div>
      </div>
    </div>
  )
}
