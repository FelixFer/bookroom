import { prisma } from '@/lib/prisma'
import { requireAuth, ok, err } from '@/lib/server-utils'
import { MAX_BOOKMARK_LABEL_LENGTH, BOOKMARK_LABEL_TOO_LONG } from '@/lib/bookmarks'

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

  const deduped = new Map<number, string | null>()

  for (const item of body) {
    if (!item || typeof item !== 'object') return err('Invalid bookmark entry', 422)
    const { slot, label } = item as { slot?: unknown; label?: unknown }
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 1 || slot > 5) {
      return err('Bookmark slot must be between 1 and 5', 422)
    }
    if (label !== null && label !== undefined && typeof label !== 'string') {
      return err('Bookmark label must be text', 422)
    }
    const normalized = typeof label === 'string' ? label.trim() || null : null
    if (normalized && normalized.length > MAX_BOOKMARK_LABEL_LENGTH) {
      return err(BOOKMARK_LABEL_TOO_LONG, 422)
    }
    deduped.set(slot, normalized)
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const [slot, normalized] of deduped) {
        await tx.bookmark.upsert({
          where: { userId_slot: { userId, slot } },
          create: { userId, slot, label: normalized },
          update: { label: normalized },
        })
        if (!normalized) {
          await tx.userBook.updateMany({
            where: { userId, bookmarkSlot: slot },
            data: { bookmarkSlot: null },
          })
        }
      }
    })
    return ok({ message: 'Changes Saved' }, 200)
  } catch (e) {
    console.error(e)
    return err('Failed to save bookmarks', 500)
  }
}
