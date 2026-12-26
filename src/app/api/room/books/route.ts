import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err, toUserBookItem, userBookSelect } from '@/lib/server-utils'
import { parseStatusList } from '@/lib/book-validation'

export const GET = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { searchParams } = new URL(request.url)
  const statuses = parseStatusList(searchParams.get('status'))
  if (statuses === null) return err('Invalid status filter', 422)

  const userBooks = await prisma.userBook.findMany({
    where: {
      userId,
      ...(statuses.length === 1
        ? { status: statuses[0] }
        : statuses.length > 1
          ? { status: { in: statuses } }
          : {}),
    },
    select: userBookSelect,
    orderBy: { updatedAt: 'desc' },
  })

  return ok({ books: userBooks.map(toUserBookItem) })
}
