import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { prisma, requireAuth } = vi.hoisted(() => ({
  prisma: {
    userBook: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
  },
  requireAuth: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({ prisma }))
vi.mock('@/lib/server-utils', async () => {
  const actual = await vi.importActual<typeof import('@/lib/server-utils')>('@/lib/server-utils')
  return { ...actual, requireAuth }
})

import { GET } from '@/app/api/room/stats/route'

const complete = (dates: string[]) => dates.map((date) => ({ updatedAt: new Date(`${date}T12:00:00.000Z`) }))

describe('room stats route', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-24T12:00:00.000Z'))
    vi.clearAllMocks()
    requireAuth.mockResolvedValue('user-1')
    prisma.userBook.count.mockResolvedValue(0)
    prisma.userBook.findMany.mockResolvedValue([])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns unauthorized when there is no authenticated user', async () => {
    requireAuth.mockResolvedValue(null)

    const response = await GET()
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Unauthorized' })
    expect(prisma.userBook.count).not.toHaveBeenCalled()
  })

  it.each([
    ['empty completed list', [], 0, 0, []],
    ['single recent day', ['2026-08-24'], 1, 1, ['2026-08-24']],
    ['broken current streak', ['2026-08-22', '2026-08-24'], 1, 1, ['2026-08-24', '2026-08-22']],
    ['longest run distinct from current', ['2026-08-20', '2026-08-21', '2026-08-22', '2026-08-24'], 1, 3, ['2026-08-24', '2026-08-22', '2026-08-21', '2026-08-20']],
  ])('%s computes streaks', async (_label, dates, current, longest, recentDates) => {
    prisma.userBook.findMany.mockResolvedValue(complete(dates as string[]))

    const response = await GET()
    const body = await response.json()
    expect(body.currentStreak).toBe(current)
    expect(body.longestStreak).toBe(longest)
    expect(body.recentDates).toEqual(recentDates)
  })

  it('caps recent dates at seven in newest-first order', async () => {
    const dates = Array.from({ length: 8 }, (_, index) => {
      const date = new Date('2026-08-17T12:00:00.000Z')
      date.setUTCDate(date.getUTCDate() + index)
      return date.toISOString().slice(0, 10)
    })
    prisma.userBook.findMany.mockResolvedValue(complete(dates))

    const body = await (await GET()).json()
    expect(body.recentDates).toEqual(dates.slice(-7).reverse())
    expect(body.currentStreak).toBe(8)
    expect(body.longestStreak).toBe(8)
  })
})
