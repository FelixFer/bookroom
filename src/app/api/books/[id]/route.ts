import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, findOwnedUserBook, parseBody, toUserBookItem, userBookSelect, withErrors } from '@/lib/server-utils'
import { STATUS_ORDER } from '@/types/book'
import { BOOKMARK_KEYS } from '@/lib/bookmarks'

type Params = { params: Promise<{ id: string }> };

const isSlot = (value: unknown) =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= BOOKMARK_KEYS.length

export const PATCH = withErrors(async (request: Request, { params }: Params) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { id } = await params

  const { userBook, response } = await findOwnedUserBook(id, userId)
  if (!userBook) return response

  const { body, response: invalidBody } = await parseBody(request)
  if (!body) return invalidBody

  const data: Record<string, unknown> = {}

  if ('status' in body) {
    if (!STATUS_ORDER.some((status) => status === body.status)) return err('Invalid status', 422)
    data.status = body.status
  }
  if ('bookmarkSlot' in body) {
    if (body.bookmarkSlot !== null && !isSlot(body.bookmarkSlot)) return err('Invalid bookmark slot', 422)
    data.bookmarkSlot = body.bookmarkSlot
  }
  if ('rating' in body) {
    const { rating } = body
    if (rating !== null && !(Number.isInteger(rating) && (rating as number) >= 1 && (rating as number) <= 5))
      return err('Rating must be between 1 and 5', 422)
    data.rating = rating
  }
  if ('notes' in body) {
    if (body.notes !== null && typeof body.notes !== 'string') return err('Invalid notes', 422)
    data.notes = body.notes
  }
  if ('favorite' in body) {
    if (typeof body.favorite !== 'boolean') return err('Invalid favorite flag', 422)
    data.favorite = body.favorite
  }

  if (Object.keys(data).length === 0) return err('No supported fields to update', 400)

  const updated = await prisma.userBook.update({
    where: { id },
    data,
    select: userBookSelect,
  })

  return ok(toUserBookItem(updated))
})

export const DELETE = withErrors(async (_request: Request, { params }: Params) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { id } = await params

  const { userBook, response } = await findOwnedUserBook(id, userId)
  if (!userBook) return response

  const bookId = userBook.bookId
  await prisma.userBook.delete({ where: { id } })

  const remaining = await prisma.userBook.count({ where: { bookId } })
  if (remaining === 0) await prisma.book.delete({ where: { id: bookId } })

  return ok({ success: true })
})
