import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err } from '@/lib/server-utils'

type Params = { params: Promise<{ id: string }> }

export const DELETE = async (_request: Request, { params }: Params) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const { id } = await params
  const entry = await prisma.readingEntry.findUnique({
    where: { id },
    select: { id: true, userId: true },
  })
  if (!entry) return err('Not found', 404)
  if (entry.userId !== userId) return err('Forbidden', 403)

  await prisma.readingEntry.delete({ where: { id } })
  return ok({ success: true })
}
