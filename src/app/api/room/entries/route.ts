import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, parseBody, findOwnedUserBook } from '@/lib/server-utils'
import { normalizeNotes, parsePageNumber } from '@/lib/book-validation'
import type { EntryKind } from '@/generated/prisma/enums'

const VALID_KINDS = new Set<string>(['NOTE', 'QUOTE'])

const isValidEntryKind = (value: unknown): value is EntryKind =>
  typeof value === 'string' && VALID_KINDS.has(value)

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
  const rawKind = searchParams.get('kind')?.trim() ?? ''
  let kindFilter: EntryKind | undefined

  if (rawKind) {
    if (!isValidEntryKind(rawKind)) return err('Invalid entry kind', 422)
    kindFilter = rawKind
  }

  const q = searchParams.get('q')?.trim() ?? ''

  const rows = await prisma.readingEntry.findMany({
    where: {
      userId,
      ...(kindFilter ? { kind: kindFilter } : {}),
      ...(q
        ? {
            OR: [
              { content: { contains: q, mode: 'insensitive' as const } },
              { userBook: { book: { title: { contains: q, mode: 'insensitive' as const } } } },
              { userBook: { book: { author: { contains: q, mode: 'insensitive' as const } } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: entrySelect,
  })

  const response = ok({ entries: rows.map(toWhisperEntry) })
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const POST = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { body, response } = await parseBody(request)
  if (!body) return response

  const rawUserBookId = typeof body.userBookId === 'string' ? body.userBookId.trim() : ''
  if (!rawUserBookId) return err('Book is required', 422)

  const owned = await findOwnedUserBook(rawUserBookId, userId)
  if (!owned.userBook) return owned.response

  let kind: EntryKind = 'QUOTE'
  if (body.kind !== undefined && body.kind !== null && body.kind !== '') {
    if (!isValidEntryKind(body.kind)) return err('Invalid entry kind', 422)
    kind = body.kind
  }

  const contentRes = normalizeNotes(body.content)
  if (!contentRes.ok) return err(contentRes.error, 422)
  if (!contentRes.value) return err('Content is required', 422)

  const pageRes = parsePageNumber(body.page, 'Page number')
  if (!pageRes.ok) return err(pageRes.error, 422)

  if (body.updateCurrentPage !== undefined && typeof body.updateCurrentPage !== 'boolean') {
    return err('updateCurrentPage must be a boolean', 422)
  }
  const updateCurrentPage = body.updateCurrentPage === true

  const created = await prisma.$transaction(async (tx) => {
    const entry = await tx.readingEntry.create({
      data: {
        userId,
        userBookId: owned.userBook.id,
        kind,
        content: contentRes.value!,
        page: pageRes.value,
      },
      select: entrySelect,
    })

    if (
      updateCurrentPage &&
      pageRes.value !== null &&
      (owned.userBook.currentPage === null || pageRes.value > owned.userBook.currentPage)
    ) {
      await tx.userBook.update({
        where: { id: owned.userBook.id },
        data: { currentPage: pageRes.value },
      })
    }

    return entry
  })

  const res = ok({ entry: toWhisperEntry(created) }, 201)
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}
