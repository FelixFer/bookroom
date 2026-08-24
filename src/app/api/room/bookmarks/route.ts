import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err } from '@/lib/server-utils'
import { MAX_BOOKMARK_LABEL_LENGTH, BOOKMARK_LABEL_TOO_LONG, BOOKMARK_KEYS } from '@/lib/bookmarks'
import { isValidBookmarkSlot } from '@/lib/validation'

export const GET = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const labeledOnly = new URL(request.url).searchParams.get('labeled') === 'true'

  const bookmarks = await prisma.bookmark.findMany({
    where: { userId, ...(labeledOnly && { label: { not: null } }) },
    select: { slot: true, label: true },
    orderBy: { slot: 'asc' },
  })

  return ok({ data: bookmarks })
}

export const PUT = async (request: Request) => {
  const userId = await requireAuth()
  if (!userId) return err('Unauthorized', 401)

  const body = (await request.json().catch(() => null)) as unknown
  if (!Array.isArray(body)) return err('Invalid payload', 422)

  if (body.length > BOOKMARK_KEYS.length) return err('Invalid payload', 422)

  const entries: { slot: number; label: string | null }[] = []
  for (const raw of body as unknown[]) {
    if (!raw || typeof raw !== 'object') return err('Invalid payload', 422)
    const { slot, label } = raw as { slot: unknown; label: unknown }
    if (!isValidBookmarkSlot(slot)) return err('Invalid bookmark slot', 422)
    if (label !== null && label !== undefined && typeof label !== 'string') {
      return err('Invalid payload', 422)
    }
    if (typeof label === 'string' && label.trim().length > MAX_BOOKMARK_LABEL_LENGTH) {
      return err(BOOKMARK_LABEL_TOO_LONG, 422)
    }
    entries.push({ slot, label: label ?? null })
  }

  try {
    await Promise.all(
      entries.map(({ slot, label }) => {
        const normalized = label?.trim() || null
        const ops: Promise<unknown>[] = [
          prisma.bookmark.upsert({
            where: { userId_slot: { userId, slot } },
            create: { userId, slot, label: normalized },
            update: { label: normalized },
          }),
        ]
        if (!normalized) {
          ops.push(
            prisma.userBook.updateMany({
              where: { userId, bookmarkSlot: slot },
              data: { bookmarkSlot: null },
            }),
          )
        }
        return Promise.all(ops)
      }),
    )
    return ok({ message: 'Changes Saved' }, 201)
  } catch (e) {
    console.error(e)
    return err('Failed to save bookmarks', 500)
  }
}
