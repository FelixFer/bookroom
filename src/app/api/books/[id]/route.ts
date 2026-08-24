import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, findOwnedUserBook, toUserBookItem, userBookSelect } from '@/lib/server-utils'
import { isReadingStatus, isValidBookmarkSlot, isValidRating, MAX_NOTES_LENGTH, NOTES_TOO_LONG } from '@/lib/validation'

type Params = { params: Promise<{ id: string }> };

export const PATCH = async (request: Request, { params }: Params) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { id } = await params

  const { userBook, response } = await findOwnedUserBook(id, userId)
  if (!userBook) return response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>

  const data: Record<string, unknown> = {}
  if ('status' in body) {
    if (!isReadingStatus(body.status)) return err('Invalid status', 422)
    data.status = body.status
  }
  if ('bookmarkSlot' in body) {
    if (body.bookmarkSlot !== null && !isValidBookmarkSlot(body.bookmarkSlot)) return err('Invalid bookmark slot', 422)
    data.bookmarkSlot = body.bookmarkSlot
  }
  if ('rating' in body) {
    if (body.rating !== null && !isValidRating(body.rating)) return err('Rating must be an integer between 1 and 5', 422)
    data.rating = body.rating
  }
  if ('notes' in body) {
    if (body.notes !== null && typeof body.notes !== 'string') return err('Invalid notes', 422)
    if (typeof body.notes === 'string' && body.notes.length > MAX_NOTES_LENGTH) return err(NOTES_TOO_LONG, 422)
    data.notes = body.notes
  }
  if ('favorite' in body) {
    if (typeof body.favorite !== 'boolean') return err('Invalid favorite', 422)
    data.favorite = body.favorite
  }

  const updated = await prisma.userBook.update({
    where: { id },
    data,
    select: userBookSelect,
  })

  return ok(toUserBookItem(updated))
}

export const DELETE = async (_request: Request, { params }: Params) => {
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
}
