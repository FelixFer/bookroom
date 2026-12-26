import { prisma } from '@/lib/prisma'
import {
  requireAuth,
  ok,
  err,
  parseBody,
  findOwnedUserBook,
  toUserBookItem,
  userBookSelect,
} from '@/lib/server-utils'
import {
  isValidStatus,
  MAX_AUTHOR_LENGTH,
  MAX_TITLE_LENGTH,
  normalizeNotes,
  parseBookmarkSlot,
  parseHttpsUrl,
  parseIsoDate,
  parsePageNumber,
  parseRating,
} from '@/lib/book-validation'
import type { ReadingStatus } from '@/generated/prisma/enums'

type Params = { params: Promise<{ id: string }> };

export const PATCH = async (request: Request, { params }: Params) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { id } = await params
  const { userBook, response } = await findOwnedUserBook(id, userId)
  if (!userBook) return response

  const { body, response: bodyError } = await parseBody(request)
  if (!body) return bodyError

  const userBookData: Record<string, unknown> = {}

  let nextStatus: ReadingStatus | undefined
  if ('status' in body) {
    if (!isValidStatus(body.status)) return err('Invalid reading status', 422)
    nextStatus = body.status
    userBookData.status = nextStatus
  }

  if ('bookmarkSlot' in body) {
    const res = parseBookmarkSlot(body.bookmarkSlot)
    if (!res.ok) return err(res.error, 422)
    userBookData.bookmarkSlot = res.value
  }

  if ('rating' in body) {
    const res = parseRating(body.rating)
    if (!res.ok) return err(res.error, 422)
    userBookData.rating = res.value
  }

  if ('notes' in body) {
    const res = normalizeNotes(body.notes)
    if (!res.ok) return err(res.error, 422)
    userBookData.notes = res.value
  }

  if ('favorite' in body) {
    if (typeof body.favorite !== 'boolean') return err('Favorite must be a boolean', 422)
    userBookData.favorite = body.favorite
  }

  if ('currentPage' in body) {
    const res = parsePageNumber(body.currentPage, 'Current page')
    if (!res.ok) return err(res.error, 422)
    userBookData.currentPage = res.value
  }

  if ('startedAt' in body) {
    const res = parseIsoDate(body.startedAt, 'Started date')
    if (!res.ok) return err(res.error, 422)
    userBookData.startedAt = res.value
  }

  if ('finishedAt' in body) {
    const res = parseIsoDate(body.finishedAt, 'Finished date')
    if (!res.ok) return err(res.error, 422)
    userBookData.finishedAt = res.value
  }

  if (nextStatus === 'READING' && !('startedAt' in body) && !userBook.startedAt) {
    userBookData.startedAt = new Date()
  }
  if (nextStatus === 'COMPLETED') {
    if (!('finishedAt' in body) && !userBook.finishedAt) {
      userBookData.finishedAt = new Date()
    }
    if (userBook.status === 'RE_READING') {
      userBookData.rereadCount = userBook.rereadCount + 1
    }
  }

  const hasBookMetaUpdate =
    'title' in body || 'author' in body || 'coverUrl' in body || 'pageCount' in body

  let nextTitle: string | undefined
  let nextAuthor: string | null | undefined
  let nextCoverUrl: string | null | undefined
  let nextPageCount: number | null | undefined

  if ('title' in body) {
    const trimmed = typeof body.title === 'string' ? body.title.trim() : ''
    if (!trimmed) return err('Title is required', 422)
    if (trimmed.length > MAX_TITLE_LENGTH) return err('Title is too long', 422)
    nextTitle = trimmed
  }

  if ('author' in body) {
    if (body.author === null || body.author === undefined) {
      nextAuthor = null
    } else if (typeof body.author === 'string') {
      const trimmed = body.author.trim()
      if (trimmed.length > MAX_AUTHOR_LENGTH) return err('Author name is too long', 422)
      nextAuthor = trimmed || null
    } else {
      return err('Author must be text', 422)
    }
  }

  if ('coverUrl' in body) {
    const res = parseHttpsUrl(body.coverUrl)
    if (!res.ok) return err(res.error, 422)
    nextCoverUrl = res.value
  }

  if ('pageCount' in body) {
    const res = parsePageNumber(body.pageCount, 'Page count')
    if (!res.ok) return err(res.error, 422)
    nextPageCount = res.value
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (hasBookMetaUpdate) {
      const currentBook = await tx.book.findUnique({ where: { id: userBook.bookId } })
      if (currentBook) {
        const mergedTitle = nextTitle !== undefined ? nextTitle : currentBook.title
        const mergedAuthor = nextAuthor !== undefined ? nextAuthor : currentBook.author
        const mergedCoverUrl = nextCoverUrl !== undefined ? nextCoverUrl : currentBook.coverUrl
        const mergedPageCount = nextPageCount !== undefined ? nextPageCount : currentBook.pageCount

        const changed =
          mergedTitle !== currentBook.title ||
          mergedAuthor !== currentBook.author ||
          mergedCoverUrl !== currentBook.coverUrl ||
          mergedPageCount !== currentBook.pageCount

        if (changed) {
          const refCount = await tx.userBook.count({ where: { bookId: currentBook.id } })
          if (refCount <= 1) {
            await tx.book.update({
              where: { id: currentBook.id },
              data: {
                title: mergedTitle,
                author: mergedAuthor,
                coverUrl: mergedCoverUrl,
                pageCount: mergedPageCount,
              },
            })
          } else {
            const forked = await tx.book.create({
              data: {
                title: mergedTitle,
                author: mergedAuthor,
                coverUrl: mergedCoverUrl,
                pageCount: mergedPageCount,
                publishedYear: currentBook.publishedYear,
                subjects: currentBook.subjects,
              },
            })
            userBookData.bookId = forked.id
          }
        }
      }
    }

    return tx.userBook.update({
      where: { id },
      data: userBookData,
      select: userBookSelect,
    })
  })

  return ok(toUserBookItem(updated))
}

export const DELETE = async (_request: Request, { params }: Params) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { id } = await params
  const { userBook, response } = await findOwnedUserBook(id, userId)
  if (!userBook) return response

  await prisma.$transaction(async (tx) => {
    await tx.userBook.delete({ where: { id } })
    const remaining = await tx.userBook.count({ where: { bookId: userBook.bookId } })
    if (remaining === 0) {
      await tx.book.delete({ where: { id: userBook.bookId } })
    }
  })

  return ok({ success: true })
}
