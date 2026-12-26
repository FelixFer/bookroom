import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err } from '@/lib/server-utils'

export const GET = async () => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const year = new Date().getUTCFullYear()
  const yearStart = new Date(Date.UTC(year, 0, 1))
  const yearPrefix = `${year}-`

  const [statusGroups, doneThisYear, favoriteCount, sessionSummary] = await Promise.all([
    prisma.userBook.groupBy({
      by: ['status'],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.userBook.count({
      where: {
        userId,
        status: 'COMPLETED',
        finishedAt: { gte: yearStart },
      },
    }),
    prisma.userBook.count({ where: { userId, favorite: true } }),
    prisma.readingSession.aggregate({
      where: { userId, sessionDate: { startsWith: yearPrefix } },
      _sum: { durationSeconds: true },
      _count: { _all: true },
    }),
  ])

  const counts = Object.fromEntries(statusGroups.map((g) => [g.status, g._count._all]))
  const totalBooks = statusGroups.reduce((acc, g) => acc + g._count._all, 0)
  const doneCount = counts.COMPLETED ?? 0
  const currentlyReading = (counts.READING ?? 0) + (counts.RE_READING ?? 0)
  const dnfCount = counts.DROPPED ?? 0
  const readingMinutesThisYear = Math.round((sessionSummary._sum.durationSeconds ?? 0) / 60)

  return ok({
    totalBooks,
    doneCount,
    doneThisYear,
    currentlyReading,
    favoriteCount,
    dnfCount,
    sessionsThisYear: sessionSummary._count._all,
    readingMinutesThisYear,
  })
}
