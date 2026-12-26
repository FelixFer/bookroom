'use client'

import { useState } from 'react'
import { getBookmarkColor } from '@/lib/bookmarks'
import { getApiErrorMessage, patchJson } from '@/lib/api'
import { useGet } from '@/hooks/useGet'
import { useSanctuary } from '@/app/_components/room/SanctuaryContext'
import { EmptyState } from '@/app/_components/EmptyState'
import { BookCover } from '@/app/_components/BookCover'
import { Button } from '@/app/_components/Button'
import { FormError } from '@/app/_components/FormField'
import type { UserBookItem } from '@/types/book'
import { LoaderOverlay } from '@/app/_components/Loader'

type Book = Pick<UserBookItem, 'id' | 'title' | 'author' | 'coverUrl' | 'bookmarkSlot' | 'notes'>;

export const TrashPanel = () => {
  const { triggerLeafRelease } = useSanctuary()
  const { data: books, loading, refetch } = useGet<{ books: Book[] }, Book[]>(
    '/api/room/books?status=DROPPED',
    (res) => res.books,
    ['bookmarks-updated', 'books-updated'],
  )
  const [rescuingId, setRescuingId] = useState<string | null>(null)
  const [rescuedMsg, setRescuedMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const rescueBook = async (book: Book) => {
    setRescuingId(book.id)
    setError(null)
    try {
      await patchJson(`/api/books/${book.id}`, { status: 'PLAN_TO_READ' })
      setRescuedMsg(`Moved “${book.title}” back to your Wishlist Shelf.`)
      window.dispatchEvent(new CustomEvent('books-updated'))
      refetch()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not move book'))
    } finally {
      setRescuingId(null)
    }
  }

  if (loading) return <LoaderOverlay />
  if (!books?.length)
    return (
      <div className="flex flex-col gap-4">
        {rescuedMsg && (
          <div className="panel-card--shelf text-center text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {rescuedMsg}
          </div>
        )}
        <EmptyState emoji="🍃">Nothing here. Books can always wait for the right moment.</EmptyState>
      </div>
    )

  return (
    <div className="flex flex-col gap-4">
      <p className="form-help text-xs">
        Books can be abandoned without guilt — and picked back up whenever the timing feels right.
      </p>
      {rescuedMsg && (
        <div className="panel-card--shelf text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {rescuedMsg}
        </div>
      )}
      <FormError error={error} />
      {books.map((b) => {
        const bookmarkColor = getBookmarkColor(b.bookmarkSlot)
        return (
          <div
            key={b.id}
            className="panel-card--shelf relative flex flex-col gap-2.5"
            style={bookmarkColor ? { borderLeftColor: bookmarkColor, borderLeftWidth: '3px' } : undefined}
          >
            {b.bookmarkSlot && (
              <div className="bookmark-card-book" style={{ backgroundColor: bookmarkColor, left: '24px' }} />
            )}
            <div className="flex gap-3 opacity-80">
              <BookCover
                coverUrl={b.coverUrl}
                title={b.title}
                className="h-16 w-11 shrink-0 rounded object-cover shadow grayscale"
                placeholderClassName="h-16 w-11 rounded bg-room-bg text-xl grayscale"
              />
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                <p className="truncate font-medium text-room-muted line-through">
                  {b.title}
                </p>
                {b.author && (
                  <p className="truncate text-xs text-room-muted">
                    {b.author}
                  </p>
                )}
                {b.notes && (
                  <p className="mt-1 line-clamp-2 text-xs italic text-room-muted">
                    &ldquo;{b.notes}&rdquo;
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                size="xs"
                onClick={() => triggerLeafRelease({ id: b.id, title: b.title })}
              >
                Let go at the window 🍃
              </Button>
              <Button
                variant="soft"
                size="xs"
                loading={rescuingId === b.id}
                onClick={() => rescueBook(b)}
              >
                Give another chance
              </Button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
