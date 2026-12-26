import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, parseBody, findOwnedUserBook } from '@/lib/server-utils'
import { normalizeNotes, parsePageNumber, parseSessionDate } from '@/lib/book-validation'
import type { EntryKind } from '@/generated/prisma/enums'

const MIN_SESSION_SECONDS = 60
const MAX_SESSION_SECONDS = 43200
const VALID_ENTRY_KINDS = new Set<string>(['NOTE', 'QUOTE'])

export const GET = async () => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const yearPrefix = `${new Date().getUTCFullYear()}-`

  const [sessions, totals] = await Promise.all([
    prisma.readingSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 15,
      select: {
        id: true,
        durationSeconds: true,
        pagesRead: true,
        sessionDate: true,
        createdAt: true,
        userBook: {
          select: {
            id: true,
            book: { select: { title: true, coverUrl: true } },
          },
        },
      },
    }),
    prisma.readingSession.aggregate({
      where: { userId, sessionDate: { startsWith: yearPrefix } },
      _sum: { durationSeconds: true, pagesRead: true },
      _count: { _all: true },
    }),
  ])

  return ok({
    sessions: sessions.map((s) => ({
      id: s.id,
      durationSeconds: s.durationSeconds,
      pagesRead: s.pagesRead,
      sessionDate: s.sessionDate,
      createdAt: s.createdAt.toISOString(),
      bookId: s.userBook?.id ?? null,
      bookTitle: s.userBook?.book.title ?? null,
      bookCoverUrl: s.userBook?.book.coverUrl ?? null,
    })),
    totalMinutesThisYear: Math.round((totals._sum.durationSeconds ?? 0) / 60),
    totalSessionsThisYear: totals._count._all,
  })
}

export const POST = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { body, response } = await parseBody(request)
  if (!body) return response

  const durationSeconds =
    typeof body.durationSeconds === 'number' ? Math.round(body.durationSeconds) : NaN
  if (
    !Number.isFinite(durationSeconds) ||
    durationSeconds < MIN_SESSION_SECONDS ||
    durationSeconds > MAX_SESSION_SECONDS
  ) {
    return err('Reading session must be between 1 minute and 12 hours', 422)
  }

  const sessionDate = parseSessionDate(body.sessionDate)
  if (!sessionDate) return err('Valid local sessionDate (YYYY-MM-DD) is required', 422)

  const currentPageRes = parsePageNumber(body.currentPage, 'Current page')
  if (!currentPageRes.ok) return err(currentPageRes.error, 422)

  const pagesReadRes = parsePageNumber(body.pagesRead, 'Pages read')
  if (!pagesReadRes.ok) return err(pagesReadRes.error, 422)

  const quickNoteRes = normalizeNotes(body.quickNote)
  if (!quickNoteRes.ok) return err(quickNoteRes.error, 422)

  let entryKind: EntryKind = 'NOTE'
  if (body.entryKind !== undefined && body.entryKind !== null && body.entryKind !== '') {
    if (typeof body.entryKind !== 'string' || !VALID_ENTRY_KINDS.has(body.entryKind)) {
      return err('Invalid entry kind', 422)
    }
    entryKind = body.entryKind as EntryKind
  }

  let ownedBookId: string | null = null
  let existingCurrentPage: number | null = null
  let existingNotes: string | null = null

  if (typeof body.userBookId === 'string' && body.userBookId.trim()) {
    const owned = await findOwnedUserBook(body.userBookId.trim(), userId)
    if (!owned.userBook) return owned.response
    ownedBookId = owned.userBook.id
    existingCurrentPage = owned.userBook.currentPage
    existingNotes = owned.userBook.notes
  }

  const computedPagesRead =
    pagesReadRes.value !== null
      ? pagesReadRes.value
      : currentPageRes.value !== null && existingCurrentPage !== null && currentPageRes.value >= existingCurrentPage
        ? currentPageRes.value - existingCurrentPage
        : null

  const session = await prisma.$transaction(async (tx) => {
    const created = await tx.readingSession.create({
      data: {
        userId,
        userBookId: ownedBookId,
        durationSeconds,
        pagesRead: computedPagesRead,
        sessionDate,
      },
      select: {
        id: true,
        durationSeconds: true,
        pagesRead: true,
        sessionDate: true,
        createdAt: true,
      },
    })

    if (ownedBookId) {
      const bookPatch: Record<string, unknown> = {}
      if (currentPageRes.value !== null) {
        bookPatch.currentPage = currentPageRes.value
      }
      if (quickNoteRes.value) {
        await tx.readingEntry.create({
          data: {
            userId,
            userBookId: ownedBookId,
            kind: entryKind,
            content: quickNoteRes.value,
            page: currentPageRes.value ?? existingCurrentPage,
          },
        })
        if (entryKind === 'NOTE') {
          bookPatch.notes = existingNotes
            ? `${existingNotes}\n\n${quickNoteRes.value}`.slice(0, 5000)
            : quickNoteRes.value
        }
      }
      if (Object.keys(bookPatch).length > 0) {
        await tx.userBook.update({ where: { id: ownedBookId }, data: bookPatch })
      }
    }

    return created
  })

  return ok(
    {
      id: session.id,
      durationSeconds: session.durationSeconds,
      pagesRead: session.pagesRead,
      sessionDate: session.sessionDate,
      createdAt: session.createdAt.toISOString(),
    },
    201,
  )
}
