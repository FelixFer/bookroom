'use client'

import { useGet } from '@/hooks/useGet'
import { LoaderOverlay } from '@/app/_components/Loader'

type Stats = {
  totalBooks: number;
  doneCount: number;
  doneThisYear: number;
  currentlyReading: number;
  favoriteCount: number;
  dnfCount: number;
  sessionsThisYear?: number;
  readingMinutesThisYear?: number;
};

export const StatsPanel = () => {
  const { data: stats, loading } = useGet<Stats>(
    '/api/room/stats',
    undefined,
    ['books-updated', 'sessions-updated'],
  )

  if (loading) return <LoaderOverlay />
  if (!stats) return <p className="form-error">Failed to load stats.</p>

  const year = new Date().getFullYear()
  const mins = stats.readingMinutesThisYear ?? 0
  const formattedTime =
    mins >= 60
      ? `${Math.floor(mins / 60)}h ${mins % 60}m`
      : `${mins}m`

  const items: { label: string; value: number | string; emoji: string }[] = [
    { label: 'Total books', value: stats.totalBooks, emoji: '📚' },
    { label: `Completed in ${year}`, value: stats.doneThisYear, emoji: '✅' },
    { label: 'Completed all time', value: stats.doneCount, emoji: '🏆' },
    { label: 'Currently reading', value: stats.currentlyReading, emoji: '📖' },
    { label: 'Favorites', value: stats.favoriteCount, emoji: '⭐' },
    ...(mins > 0
      ? [{ label: `Quiet reading (${year})`, value: formattedTime, emoji: '🍵' }]
      : []),
    { label: 'Abandoned', value: stats.dnfCount, emoji: '🍃' },
  ]

  return (
    <div className="flex flex-col gap-3">
      {items.map(({ label, value, emoji }) => (
        <div
          key={label}
          className="panel-card--shelf flex items-center justify-between"
        >
          <span className="text-sm text-room-muted">
            <span aria-hidden="true">{emoji} </span>
            {label}
          </span>
          <span className="text-xl font-bold text-room-text">
            {value}
          </span>
        </div>
      ))}
    </div>
  )
}
