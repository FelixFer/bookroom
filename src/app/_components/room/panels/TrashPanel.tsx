'use client'

import { useGet } from '@/hooks/useGet'
import { EmptyState } from '@/app/_components/EmptyState'
import { BookCover } from '@/app/_components/BookCover'
import { ShelfCard } from '@/app/_components/ShelfCard'
import type { UserBookItem } from '@/types/book'
import { LoaderOverlay } from '@/app/_components/Loader'
import { BOOKS_UPDATED, BOOKMARKS_UPDATED } from '@/lib/events'

type Book = Pick<UserBookItem, 'id' | 'title' | 'author' | 'coverUrl' | 'bookmarkSlot'>;

export const TrashPanel = () => {
  const { data: books, loading } = useGet<{ books: Book[] }, Book[]>(
    '/api/room/books?status=DROPPED',
    (res) => res.books,
    [BOOKMARKS_UPDATED, BOOKS_UPDATED],
  )

  if (loading) return <LoaderOverlay />
  if (!books?.length)
    return <EmptyState emoji="🗑️">Nothing here. Every book deserves a chance!</EmptyState>

  return (
    <div className="flex flex-col gap-4">
      <p className="form-help text-xs">Books you started but didn&apos;t finish.</p>
      {books.map((b) => {
        return (
          <ShelfCard key={b.id} bookmarkSlot={b.bookmarkSlot} className="opacity-70">
            <BookCover
              coverUrl={b.coverUrl}
              title={b.title}
              className="h-16 w-10 shrink-0 rounded object-cover shadow grayscale"
            />
            <div className="flex flex-col justify-center gap-1">
              <p className="font-medium text-room-muted line-through">
                {b.title}
              </p>
              {b.author && (
                <p className="text-xs text-room-muted">
                  {b.author}
                </p>
              )}
            </div>
          </ShelfCard>
        )
      })}
    </div>
  )
}
