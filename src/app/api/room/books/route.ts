import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, toUserBookItem, userBookSelect } from '@/lib/server-utils'
import { isReadingStatus } from '@/lib/validation'

export const GET = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { searchParams } = new URL(request.url)
  const rawStatus = searchParams.get('status')
  if (rawStatus !== null && !isReadingStatus(rawStatus)) return err('Invalid status', 422)
  const statusParam = rawStatus

  const userBooks = await prisma.userBook.findMany({
    where: { userId, ...(statusParam ? { status: statusParam } : {}) },
    select: userBookSelect,
    orderBy: { updatedAt: 'desc' },
  })

  return ok({ books: userBooks.map(toUserBookItem) })
}
