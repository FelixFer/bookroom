import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err } from '@/lib/server-utils'
import { parseSessionDate } from '@/lib/book-validation'
import type { EntryKind, ReadingStatus } from '@/generated/prisma/enums'

const ACTIVE_STATUSES: ReadingStatus[] = ['READING', 'RE_READING']

const bookSelect = {
  id: true,
  status: true,
  currentPage: true,
  book: {
    select: {
      title: true,
      author: true,
      coverUrl: true,
      pageCount: true,
    },
  },
} as const

const entrySelect = {
  id: true,
  userBookId: true,
  kind: true,
  content: true,
  page: true,
  createdAt: true,
  userBook: {
    select: {
      book: {
        select: {
          title: true,
          author: true,
          coverUrl: true,
        },
      },
    },
  },
} as const

type EntryRow = {
  id: string
  userBookId: string
  kind: EntryKind
  content: string
  page: number | null
  createdAt: Date
  userBook: {
    book: {
      title: string
      author: string | null
      coverUrl: string | null
    }
  }
}

const toWhisperEntry = (row: EntryRow) => ({
  id: row.id,
  userBookId: row.userBookId,
  kind: row.kind,
  content: row.content,
  page: row.page,
  createdAt: row.createdAt.toISOString(),
  bookTitle: row.userBook.book.title,
  bookAuthor: row.userBook.book.author,
  bookCoverUrl: row.userBook.book.coverUrl,
})

export const GET = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { searchParams } = new URL(request.url)
  const rawDate = searchParams.get('date')
  let sessionDate = new Date().toISOString().slice(0, 10)

  if (rawDate !== null && rawDate.trim() !== '') {
    const parsed = parseSessionDate(rawDate)
    if (!parsed) return err('Valid local date (YYYY-MM-DD) is required', 422)
    sessionDate = parsed
  }

  const [activeBooks, otherBooks, quoteRows, noteRows, todaySummary] = await Promise.all([
    prisma.userBook.findMany({
      where: { userId, status: { in: ACTIVE_STATUSES } },
      orderBy: { updatedAt: 'desc' },
      take: 40,
      select: bookSelect,
    }),
    prisma.userBook.findMany({
      where: { userId, status: { notIn: ACTIVE_STATUSES } },
      orderBy: { updatedAt: 'desc' },
      take: 40,
      select: bookSelect,
    }),
    prisma.readingEntry.findMany({
      where: { userId, kind: 'QUOTE' },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: entrySelect,
    }),
    prisma.readingEntry.findMany({
      where: { userId, kind: 'NOTE' },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: entrySelect,
    }),
    prisma.readingSession.aggregate({
      where: { userId, sessionDate },
      _sum: { durationSeconds: true },
      _count: { _all: true },
    }),
  ])

  const books = [...activeBooks, ...otherBooks].slice(0, 40).map((ub) => ({
    id: ub.id,
    title: ub.book.title,
    author: ub.book.author,
    coverUrl: ub.book.coverUrl,
    status: ub.status,
    currentPage: ub.currentPage,
    pageCount: ub.book.pageCount,
  }))

  const echoes = [...quoteRows, ...noteRows].slice(0, 30).map(toWhisperEntry)

  const response = ok({
    books,
    echoes,
    todayMinutes: Math.round((todaySummary._sum.durationSeconds ?? 0) / 60),
    todaySessions: todaySummary._count._all,
  })
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
