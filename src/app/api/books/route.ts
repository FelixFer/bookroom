import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, parseBody, toUserBookItem, userBookSelect } from '@/lib/server-utils'
import {
  isValidStatus,
  MAX_AUTHOR_LENGTH,
  MAX_TITLE_LENGTH,
  normalizeIsbn13,
  normalizeNotes,
  normalizeOpenLibraryKey,
  normalizeSubjects,
  parseBookmarkSlot,
  parseHttpsUrl,
  parseIsoDate,
  parsePageNumber,
  parsePublishedYear,
  parseRating,
} from '@/lib/book-validation'
import { DEFAULT_STATUS } from '@/types/book'
import type { ReadingStatus } from '@/generated/prisma/enums'

const isPrismaUniqueError = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error as { code?: unknown }).code === 'P2002'

export const POST = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { body, response } = await parseBody(request)
  if (!body) return response

  const title = typeof body.title === 'string' ? body.title.trim() : ''
  if (!title) return err('Title is required', 422)
  if (title.length > MAX_TITLE_LENGTH) return err('Title is too long', 422)

  const rawAuthor = typeof body.author === 'string' ? body.author.trim() : ''
  if (rawAuthor.length > MAX_AUTHOR_LENGTH) return err('Author name is too long', 422)
  const author = rawAuthor || null

  const coverRes = parseHttpsUrl(body.coverUrl)
  if (!coverRes.ok) return err(coverRes.error, 422)

  let status: ReadingStatus = DEFAULT_STATUS
  if (body.status !== undefined && body.status !== null && body.status !== '') {
    if (!isValidStatus(body.status)) return err('Invalid reading status', 422)
    status = body.status
  }

  const bookmarkRes = parseBookmarkSlot(body.bookmarkSlot)
  if (!bookmarkRes.ok) return err(bookmarkRes.error, 422)

  const ratingRes = parseRating(body.rating)
  if (!ratingRes.ok) return err(ratingRes.error, 422)

  const notesRes = normalizeNotes(body.notes)
  if (!notesRes.ok) return err(notesRes.error, 422)

  const pageCountRes = parsePageNumber(body.pageCount, 'Page count')
  if (!pageCountRes.ok) return err(pageCountRes.error, 422)

  const currentPageRes = parsePageNumber(body.currentPage, 'Current page')
  if (!currentPageRes.ok) return err(currentPageRes.error, 422)

  const publishedYearRes = parsePublishedYear(body.publishedYear)
  if (!publishedYearRes.ok) return err(publishedYearRes.error, 422)

  const startedAtRes = parseIsoDate(body.startedAt, 'Started date')
  if (!startedAtRes.ok) return err(startedAtRes.error, 422)

  const finishedAtRes = parseIsoDate(body.finishedAt, 'Finished date')
  if (!finishedAtRes.ok) return err(finishedAtRes.error, 422)

  const favorite = typeof body.favorite === 'boolean' ? body.favorite : false
  const openLibraryKey = normalizeOpenLibraryKey(body.openLibraryKey)
  const isbn13 = normalizeIsbn13(body.isbn13)
  const subjects = normalizeSubjects(body.subjects)

  let book = openLibraryKey
    ? await prisma.book.findUnique({ where: { openLibraryKey } })
    : null

  if (!book && isbn13) {
    book = await prisma.book.findUnique({ where: { isbn13 } })
  }

  if (!book) {
    book = await prisma.book.findFirst({
      where: {
        title: { equals: title, mode: 'insensitive' },
        author: author ? { equals: author, mode: 'insensitive' } : null,
      },
    })
  }

  if (!book) {
    book = await prisma.book.create({
      data: {
        title,
        author,
        coverUrl: coverRes.value,
        pageCount: pageCountRes.value,
        publishedYear: publishedYearRes.value,
        openLibraryKey,
        isbn13,
        subjects,
      },
    })
  } else {
    const backfill: Record<string, unknown> = {}
    if (!book.coverUrl && coverRes.value) backfill.coverUrl = coverRes.value
    if (!book.pageCount && pageCountRes.value) backfill.pageCount = pageCountRes.value
    if (!book.publishedYear && publishedYearRes.value) backfill.publishedYear = publishedYearRes.value
    if (book.subjects.length === 0 && subjects.length > 0) backfill.subjects = subjects
    if (Object.keys(backfill).length > 0) {
      book = await prisma.book.update({ where: { id: book.id }, data: backfill })
    }
  }

  const startedAt =
    startedAtRes.value ?? (status === 'READING' || status === 'RE_READING' ? new Date() : null)
  const finishedAt =
    finishedAtRes.value ?? (status === 'COMPLETED' ? new Date() : null)

  try {
    const userBook = await prisma.userBook.create({
      data: {
        userId,
        bookId: book.id,
        status,
        bookmarkSlot: bookmarkRes.value,
        rating: ratingRes.value,
        notes: notesRes.value,
        favorite,
        currentPage: currentPageRes.value,
        startedAt,
        finishedAt,
      },
      select: userBookSelect,
    })

    return ok(toUserBookItem(userBook), 201)
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return err('Book already in your collection', 409)
    }
    console.error(error)
    return err('Failed to add book', 500)
  }
}
