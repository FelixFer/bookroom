'use client'

import { useState } from 'react'
import { getApiErrorMessage, getJson, patchJson } from '@/lib/api'
import { BOOKMARK_COLORS, BOOKMARK_KEYS, type TBookMark } from '@/lib/bookmarks'
import { useGet } from '@/hooks/useGet'
import { Button } from '@/app/_components/Button'
import { LoaderOverlay } from '@/app/_components/Loader'
import { BookCover } from '@/app/_components/BookCover'
import { FormError } from '@/app/_components/FormField'
import { STATUS_LABELS, type UserBookItem } from '@/types/book'

type PickedBook = Pick<UserBookItem, 'id' | 'title' | 'author' | 'coverUrl' | 'status' | 'bookmarkSlot' | 'pageCount'>

type Scope = 'wishlist' | 'unread' | 'any'

const SCOPE_PARAMS: Record<Scope, string> = {
  wishlist: 'PLAN_TO_READ',
  unread: 'PLAN_TO_READ,ON_HOLD',
  any: '',
}

const CAT_QUIPS = [
  'The cat nudged this one gently off the shelf…',
  'The cat curled up right beside this spine…',
  'A quiet paw landed on this cover…',
  'Purrs of approval for tonight’s pick…',
]

export const CatPanel = () => {
  const { data: bookmarks } = useGet<{ data: TBookMark[] }, TBookMark[]>(
    '/api/room/bookmarks?labeled=true',
    (res) => res.data,
    'bookmarks-updated',
  )

  const [scope, setScope] = useState<Scope>('wishlist')
  const [slotFilter, setSlotFilter] = useState<number | null>(null)
  const [book, setBook] = useState<PickedBook | null | 'empty'>(null)
  const [quipIndex, setQuipIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const [startedTitle, setStartedTitle] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const roll = async (overrideScope?: Scope, overrideSlot?: number | null) => {
    const activeScope = overrideScope ?? scope
    const activeSlot = overrideSlot !== undefined ? overrideSlot : slotFilter
    setLoading(true)
    setError(null)
    setStartedTitle(null)
    try {
      const params = new URLSearchParams()
      if (SCOPE_PARAMS[activeScope]) params.set('status', SCOPE_PARAMS[activeScope])
      if (activeSlot !== null) params.set('bookmarkSlot', String(activeSlot))
      const qs = params.toString()
      const data = await getJson<{ book: PickedBook | null }>(
        `/api/room/random${qs ? `?${qs}` : ''}`,
      )
      setBook(data.book ?? 'empty')
      setQuipIndex((i) => (i + 1) % CAT_QUIPS.length)
    } catch (err) {
      setError(getApiErrorMessage(err, 'The cat got distracted. Try again!'))
    } finally {
      setLoading(false)
    }
  }

  const startReading = async () => {
    if (!book || book === 'empty') return
    setStarting(true)
    setError(null)
    try {
      await patchJson(`/api/books/${book.id}`, { status: 'READING' })
      setStartedTitle(book.title)
      setBook({ ...book, status: 'READING' })
      window.dispatchEvent(new CustomEvent('books-updated'))
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not move book to Reading Desk'))
    } finally {
      setStarting(false)
    }
  }

  return (
    <>
      <div className="flex flex-col items-center gap-4 pt-1 text-center">
        <p className="text-sm text-room-muted">
          <span aria-hidden="true">🐱 </span>
          {book && book !== 'empty' ? CAT_QUIPS[quipIndex] : 'Ask the cat to pick your next quiet read.'}
        </p>

        <div className="flex flex-wrap justify-center gap-1.5">
          {([
            ['wishlist', 'Wishlist'],
            ['unread', 'Wishlist & Waiting'],
            ['any', 'Whole Library'],
          ] as const).map(([key, label]) => (
            <Button
              key={key}
              variant={scope === key ? 'filled' : 'soft'}
              size="xs"
              onClick={() => {
                setScope(key)
                if (book !== null) roll(key, slotFilter)
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        {bookmarks && bookmarks.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {bookmarks.map((b) => {
              const active = slotFilter === b.slot
              const color = BOOKMARK_COLORS[BOOKMARK_KEYS[b.slot - 1]]
              return (
                <button
                  key={b.slot}
                  type="button"
                  onClick={() => {
                    const nextSlot = active ? null : b.slot
                    setSlotFilter(nextSlot)
                    if (book !== null) roll(scope, nextSlot)
                  }}
                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-xs transition ${
                    active
                      ? 'border-transparent text-white shadow-xs'
                      : 'border-amber-900/20 text-room-text hover:bg-amber-900/5 dark:border-amber-200/20 dark:hover:bg-amber-200/10'
                  }`}
                  style={active ? { backgroundColor: color } : { borderLeftColor: color, borderLeftWidth: '3px' }}
                >
                  {b.label}
                </button>
              )
            })}
          </div>
        )}

        {book === null && (
          <Button variant="filled" onClick={() => roll()} loading={loading} className="mt-2">
            Surprise me!
          </Button>
        )}

        {book === 'empty' && (
          <div className="flex flex-col items-center gap-3 py-2">
            <p className="form-help">
              No matching books on this shelf yet. Try switching the filter or adding a book!
            </p>
            {scope !== 'any' && (
              <Button
                variant="outline"
                size="s"
                onClick={() => {
                  setScope('any')
                  setSlotFilter(null)
                  roll('any', null)
                }}
              >
                Pick from whole library
              </Button>
            )}
          </div>
        )}

        {book && book !== 'empty' && (
          <div className="flex w-full flex-col items-center gap-3 pt-1">
            <BookCover
              coverUrl={book.coverUrl}
              title={book.title}
              className="h-44 w-28 rounded-lg object-cover shadow-md"
              placeholderClassName="h-44 w-28 rounded-lg bg-room-bg text-4xl"
            />
            <div>
              <p className="font-semibold text-room-text">{book.title}</p>
              {book.author && <p className="text-sm text-room-muted">{book.author}</p>}
              <p className="mt-1 text-xs text-room-muted">
                {STATUS_LABELS[book.status]}
                {book.pageCount ? ` · ${book.pageCount} pages` : ''}
              </p>
            </div>

            {startedTitle && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Placed on your Reading Table!
              </p>
            )}

            <div className="flex w-full gap-2 pt-1">
              {book.status !== 'READING' && (
                <Button
                  variant="filled"
                  size="s"
                  className="flex-1"
                  loading={starting}
                  onClick={startReading}
                >
                  Place on Reading Table
                </Button>
              )}
              <Button
                variant="outline"
                size="s"
                className={book.status === 'READING' ? 'w-full' : ''}
                onClick={() => roll()}
                loading={loading}
              >
                <span aria-hidden="true">🎲 </span>Roll again
              </Button>
            </div>
          </div>
        )}

        <FormError error={error} />
      </div>
      {loading && <LoaderOverlay />}
    </>
  )
}
