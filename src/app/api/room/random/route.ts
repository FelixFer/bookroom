import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err } from '@/lib/server-utils'
import { parseBookmarkSlot, parseStatusList } from '@/lib/book-validation'

export const GET = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { searchParams } = new URL(request.url)
  const statuses = parseStatusList(searchParams.get('status'))
  if (statuses === null) return err('Invalid status filter', 422)

  const rawSlot = searchParams.get('bookmarkSlot')
  const parsedSlot = rawSlot !== null && rawSlot !== '' ? parseBookmarkSlot(Number(rawSlot)) : { ok: true as const, value: null }
  if (!parsedSlot.ok) return err(parsedSlot.error, 422)

  const where = {
    userId,
    ...(statuses.length === 1
      ? { status: statuses[0] }
      : statuses.length > 1
        ? { status: { in: statuses } }
        : {}),
    ...(parsedSlot.value !== null ? { bookmarkSlot: parsedSlot.value } : {}),
  }

  const count = await prisma.userBook.count({ where })
  if (count === 0) return ok({ book: null })

  const userBook = await prisma.userBook.findFirst({
    where,
    skip: Math.floor(Math.random() * count),
    select: {
      id: true,
      status: true,
      bookmarkSlot: true,
      book: { select: { id: true, title: true, author: true, coverUrl: true, pageCount: true } },
    },
  })

  return ok({
    book: userBook
      ? {
          id: userBook.id,
          bookId: userBook.book.id,
          title: userBook.book.title,
          author: userBook.book.author,
          coverUrl: userBook.book.coverUrl,
          pageCount: userBook.book.pageCount,
          status: userBook.status,
          bookmarkSlot: userBook.bookmarkSlot,
        }
      : null,
  })
}
