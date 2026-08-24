import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, parseBody, toUserBookItem, userBookSelect, withErrors, isUniqueConstraintError } from '@/lib/server-utils'
import { DEFAULT_STATUS, STATUS_ORDER } from '@/types/book'
import type { ReadingStatus } from '@/generated/prisma/enums'

export const POST = withErrors(async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { body, response } = await parseBody(request)
  if (!body) return response

  const title = typeof body.title === 'string' ? body.title.trim() : ''
  if (!title) return err('Title is required', 400)

  const author = typeof body.author === 'string' ? body.author.trim() || null : null
  const coverUrl = typeof body.coverUrl === 'string' ? body.coverUrl.trim() || null : null
  const status = (body.status ?? DEFAULT_STATUS) as ReadingStatus
  if (!STATUS_ORDER.includes(status)) return err('Invalid status', 422)

  const bookmarkSlot = typeof body.bookmarkSlot === 'number' ? body.bookmarkSlot : null

  let book = await prisma.book.findFirst({
    where: { title: { equals: title, mode: 'insensitive' }, author },
  })

  if (!book) {
    book = await prisma.book.create({ data: { title, author, coverUrl } })
  }

  const existing = await prisma.userBook.findUnique({
    where: { userId_bookId: { userId, bookId: book.id } },
  })
  if (existing) return err('Book already in your collection', 409)

  try {
    const userBook = await prisma.userBook.create({
      data: { userId, bookId: book.id, status, bookmarkSlot },
      select: userBookSelect,
    })
    return ok(toUserBookItem(userBook), 201)
  } catch (error) {
    // Concurrent request added the same book between the check and the insert.
    if (isUniqueConstraintError(error)) return err('Book already in your collection', 409)
    throw error
  }
})
