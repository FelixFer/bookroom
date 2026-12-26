'use client'

import { useState } from 'react'
import { getBookmarkColor } from '@/lib/bookmarks'
import { getApiErrorMessage, patchJson } from '@/lib/api'
import { useGet } from '@/hooks/useGet'
import { EmptyState } from '@/app/_components/EmptyState'
import { BookCover } from '@/app/_components/BookCover'
import { Button } from '@/app/_components/Button'
import { FormError } from '@/app/_components/FormField'
import { LoaderOverlay } from '@/app/_components/Loader'
import { getLocalDateString, useSanctuary } from '@/app/_components/room/SanctuaryContext'
import type { UserBookItem } from '@/types/book'

type ActiveMode = 'progress' | 'note' | 'finish'

export const ReadingTablePanel = () => {
  const { setSessionBook, openSessionDrawer } = useSanctuary()
  const { data: books, loading, refetch } = useGet<{ books: UserBookItem[] }, UserBookItem[]>(
    '/api/room/books?status=READING,RE_READING',
    (res) => res.books,
    ['bookmarks-updated', 'books-updated'],
  )

  const [expanded, setExpanded] = useState<{ bookId: string; mode: ActiveMode } | null>(null)
  const [pageInput, setPageInput] = useState('')
  const [totalPagesInput, setTotalPagesInput] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [finishRating, setFinishRating] = useState<number | null>(null)
  const [finishFavorite, setFinishFavorite] = useState(false)
  const [finishDate, setFinishDate] = useState(getLocalDateString())
  const [finishNotes, setFinishNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [celebration, setCelebration] = useState<string | null>(null)

  const openMode = (book: UserBookItem, mode: ActiveMode) => {
    setError(null)
    if (expanded?.bookId === book.id && expanded.mode === mode) {
      setExpanded(null)
      return
    }
    setExpanded({ bookId: book.id, mode })
    if (mode === 'progress') {
      setPageInput(book.currentPage != null ? String(book.currentPage) : '')
      setTotalPagesInput(book.pageCount != null ? String(book.pageCount) : '')
    } else if (mode === 'note') {
      setNoteInput(book.notes ?? '')
    } else if (mode === 'finish') {
      setFinishRating(book.rating)
      setFinishFavorite(book.favorite)
      setFinishDate(getLocalDateString())
      setFinishNotes(book.notes ?? '')
    }
  }

  const saveProgress = async (book: UserBookItem) => {
    setBusy(true)
    setError(null)
    try {
      const currentPage = pageInput.trim() === '' ? null : Number(pageInput.trim())
      const pageCount = totalPagesInput.trim() === '' ? null : Number(totalPagesInput.trim())
      await patchJson(`/api/books/${book.id}`, { currentPage, pageCount })
      setExpanded(null)
      window.dispatchEvent(new CustomEvent('books-updated'))
      refetch()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update progress'))
    } finally {
      setBusy(false)
    }
  }

  const saveNote = async (book: UserBookItem) => {
    setBusy(true)
    setError(null)
    try {
      await patchJson(`/api/books/${book.id}`, { notes: noteInput.trim() || null })
      setExpanded(null)
      window.dispatchEvent(new CustomEvent('books-updated'))
      refetch()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save note'))
    } finally {
      setBusy(false)
    }
  }

  const finishBook = async (book: UserBookItem) => {
    setBusy(true)
    setError(null)
    try {
      await patchJson(`/api/books/${book.id}`, {
        status: 'COMPLETED',
        rating: finishRating,
        favorite: finishFavorite,
        finishedAt: finishDate || getLocalDateString(),
        notes: finishNotes.trim() || null,
        ...(book.pageCount ? { currentPage: book.pageCount } : {}),
      })
      setExpanded(null)
      setCelebration(`Shelved “${book.title}” on your Finished Shelf.`)
      window.dispatchEvent(new CustomEvent('books-updated'))
      refetch()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not mark book as finished'))
    } finally {
      setBusy(false)
    }
  }

  const startTeaSession = (book: UserBookItem) => {
    setSessionBook({
      id: book.id,
      title: book.title,
      author: book.author,
      coverUrl: book.coverUrl,
      currentPage: book.currentPage,
      pageCount: book.pageCount,
    })
    openSessionDrawer()
  }

  if (loading) return <LoaderOverlay />

  if (!books?.length) {
    return (
      <div className="flex flex-col gap-4">
        {celebration && (
          <div className="panel-card--shelf text-center text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {celebration}
          </div>
        )}
        <EmptyState emoji="📖">
          Your reading table is clear. Pick a book from your shelves or ask the cat for a surprise!
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {celebration && (
        <div className="panel-card--shelf flex items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <span>{celebration}</span>
          <button
            type="button"
            onClick={() => setCelebration(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
            aria-label="Dismiss message"
          >
            ✕
          </button>
        </div>
      )}

      {books.map((b) => {
        const bookmarkColor = getBookmarkColor(b.bookmarkSlot)
        const pct =
          b.currentPage != null && b.pageCount && b.pageCount > 0
            ? Math.min(100, Math.round((b.currentPage / b.pageCount) * 100))
            : null
        const isExpanded = expanded?.bookId === b.id

        return (
          <div
            key={b.id}
            className="panel-card--shelf relative flex flex-col gap-3"
            style={bookmarkColor ? { borderLeftColor: bookmarkColor, borderLeftWidth: '3px' } : undefined}
          >
            {b.bookmarkSlot && (
              <div className="bookmark-card-book" style={{ backgroundColor: bookmarkColor, left: '24px' }} />
            )}

            <div className="flex gap-3">
              <BookCover
                coverUrl={b.coverUrl}
                title={b.title}
                className="h-20 w-14 shrink-0 rounded object-cover shadow"
                placeholderClassName="h-20 w-14 rounded bg-room-bg text-2xl"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-2 font-semibold leading-snug text-room-text">
                    {b.title}
                  </p>
                  {b.status === 'RE_READING' && (
                    <span className="shrink-0 rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                      Re-reading
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-room-muted">
                  {b.author ?? '—'}
                </p>

                {pct !== null ? (
                  <div className="mt-1 flex flex-col gap-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-amber-900/15 dark:bg-amber-200/15">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all dark:bg-emerald-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-room-muted">
                      Page {b.currentPage} of {b.pageCount} · {pct}%
                    </p>
                  </div>
                ) : b.currentPage != null ? (
                  <p className="mt-0.5 text-[11px] text-room-muted">
                    At page {b.currentPage}
                  </p>
                ) : null}

                {b.notes && !isExpanded && (
                  <p className="mt-0.5 line-clamp-2 text-xs italic text-room-muted">
                    &ldquo;{b.notes}&rdquo;
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Button
                variant={isExpanded && expanded.mode === 'progress' ? 'filled' : 'soft'}
                size="xs"
                onClick={() => openMode(b, 'progress')}
              >
                Progress
              </Button>
              <Button
                variant={isExpanded && expanded.mode === 'note' ? 'filled' : 'soft'}
                size="xs"
                onClick={() => openMode(b, 'note')}
              >
                Note
              </Button>
              <Button
                variant="soft"
                size="xs"
                onClick={() => startTeaSession(b)}
              >
                🍵 Brew &amp; Read
              </Button>
              <Button
                variant={isExpanded && expanded.mode === 'finish' ? 'filled' : 'outline'}
                size="xs"
                className="ml-auto"
                onClick={() => openMode(b, 'finish')}
              >
                Finish ✓
              </Button>
            </div>

            {isExpanded && expanded.mode === 'progress' && (
              <div className="flex flex-col gap-2.5 border-t border-amber-900/15 pt-3 dark:border-amber-200/15">
                <div className="grid grid-cols-2 gap-2">
                  <label className="form-label text-xs">
                    Current page
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      className="form-input text-sm"
                      value={pageInput}
                      onChange={(e) => setPageInput(e.target.value)}
                      placeholder="0"
                    />
                  </label>
                  <label className="form-label text-xs">
                    Total pages
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      className="form-input text-sm"
                      value={totalPagesInput}
                      onChange={(e) => setTotalPagesInput(e.target.value)}
                      placeholder="Optional"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="soft"
                    size="xs"
                    onClick={() => setPageInput(String((Number(pageInput) || 0) + 10))}
                  >
                    +10p
                  </Button>
                  <Button
                    variant="soft"
                    size="xs"
                    onClick={() => setPageInput(String((Number(pageInput) || 0) + 25))}
                  >
                    +25p
                  </Button>
                  <Button
                    variant="filled"
                    size="xs"
                    className="ml-auto"
                    loading={busy}
                    onClick={() => saveProgress(b)}
                  >
                    Save
                  </Button>
                </div>
                <FormError error={error} />
              </div>
            )}

            {isExpanded && expanded.mode === 'note' && (
              <div className="flex flex-col gap-2.5 border-t border-amber-900/15 pt-3 dark:border-amber-200/15">
                <textarea
                  className="form-input min-h-20 resize-y text-sm"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Jot down a passing thought or favorite line…"
                  aria-label={`Notes for ${b.title}`}
                />
                <FormError error={error} />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="xs" onClick={() => setExpanded(null)}>
                    Cancel
                  </Button>
                  <Button variant="filled" size="xs" loading={busy} onClick={() => saveNote(b)}>
                    Save note
                  </Button>
                </div>
              </div>
            )}

            {isExpanded && expanded.mode === 'finish' && (
              <div className="flex flex-col gap-3 border-t border-amber-900/15 pt-3 dark:border-amber-200/15">
                <p className="text-xs font-medium text-room-text">
                  Ready to place this book on your Finished Shelf?
                </p>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-room-muted">Rating</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="cursor-pointer text-lg leading-none text-amber-500"
                        onClick={() => setFinishRating(finishRating === n ? null : n)}
                        aria-label={`${n} star`}
                      >
                        {n <= (finishRating ?? 0) ? '★' : '☆'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="form-label text-xs">
                  Finished date
                  <input
                    type="date"
                    className="form-input text-sm"
                    value={finishDate}
                    onChange={(e) => setFinishDate(e.target.value)}
                  />
                </label>

                <label className="form-label text-xs">
                  Closing thought (optional)
                  <textarea
                    className="form-input min-h-16 resize-y text-sm"
                    value={finishNotes}
                    onChange={(e) => setFinishNotes(e.target.value)}
                    placeholder="How did this story leave you feeling?"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs text-room-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={finishFavorite}
                    onChange={(e) => setFinishFavorite(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Mark as favorite ⭐
                </label>

                <FormError error={error} />

                <div className="flex gap-2">
                  <Button
                    variant="filled"
                    size="s"
                    className="flex-1"
                    loading={busy}
                    onClick={() => finishBook(b)}
                  >
                    Finish &amp; Shelve
                  </Button>
                  <Button variant="outline" size="s" onClick={() => setExpanded(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
