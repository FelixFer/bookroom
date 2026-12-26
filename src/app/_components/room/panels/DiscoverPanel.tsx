'use client'

import { useState } from 'react'
import axios from 'axios'
import { postJson, getJson } from '@/lib/api'
import { DEFAULT_STATUS, type OpenLibSearchResult } from '@/types/book'
import { Button } from '@/app/_components/Button'
import { LoaderOverlay } from '@/app/_components/Loader'
import { EmptyState } from '@/app/_components/EmptyState'
import { BookCover } from '@/app/_components/BookCover'
import { FormError } from '@/app/_components/FormField'
import { StatusSelect, BookmarkSelect } from '@/app/_components/BookFormFields'
import { useSubmit } from '@/hooks/useSubmit'

export const DiscoverPanel = () => {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<string>(DEFAULT_STATUS)
  const [bookmarkSlot, setBookmarkSlot] = useState<number | null>(null)
  const [results, setResults] = useState<OpenLibSearchResult[]>([])
  const [bookState, setBookState] = useState<Record<string, 'adding' | 'added' | 'owned'>>({})

  const { handleSubmit: search, loading, error } = useSubmit(async () => {
    if (!query.trim()) return
    setResults([])
    setBookState({})
    const data = await getJson<{ docs: OpenLibSearchResult[] }>(
      `/api/books/search?q=${encodeURIComponent(query.trim())}`,
    )
    setResults(data.docs ?? [])
  }, 'Could not reach Open Library. Check your connection.')

  const addBook = async (book: OpenLibSearchResult) => {
    setBookState((prev) => ({ ...prev, [book.key]: 'adding' }))
    try {
      await postJson('/api/books', {
        title: book.title,
        author: book.author ?? book.author_name?.[0] ?? null,
        coverUrl: book.coverUrl,
        pageCount: book.pageCount,
        publishedYear: book.first_publish_year ?? null,
        openLibraryKey: book.key,
        isbn13: book.isbn13,
        subjects: book.subjects,
        status,
        bookmarkSlot,
      })
      setBookState((prev) => ({ ...prev, [book.key]: 'added' }))
      window.dispatchEvent(new CustomEvent('books-updated'))
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        setBookState((prev) => ({ ...prev, [book.key]: 'owned' }))
      } else {
        setBookState((prev) => {
          const next = { ...prev }
          delete next[book.key]
          return next
        })
      }
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form className="flex gap-2" onSubmit={search}>
        <input
          className="form-input flex-1 text-sm"
          placeholder="Search by title or author…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button type="submit" variant="filled" loading={loading}>
          Search
        </Button>
      </form>

      <div className="grid grid-cols-2 gap-2.5">
        <StatusSelect value={status} onChange={setStatus} />
        <BookmarkSelect value={bookmarkSlot} onChange={setBookmarkSlot} />
      </div>

      {loading && <LoaderOverlay />}

      <FormError error={error} />

      {!loading && results.length === 0 && !error && (
        <EmptyState emoji="🔍">
          Search millions of books from Open Library.
          <br />
          Choose a shelf above and add it in one tap.
        </EmptyState>
      )}

      {results.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {results.map((book) => {
            const state = bookState[book.key]

            return (
              <div
                key={book.key}
                className="panel-card--shelf flex flex-col overflow-hidden"
              >
                <div className="flex h-32 items-center justify-center bg-room-bg">
                  <BookCover
                    coverUrl={book.coverUrl}
                    title={book.title}
                    className="h-full w-full object-cover"
                    placeholderClassName="text-3xl"
                  />
                </div>

                <div className="flex flex-1 flex-col gap-1 p-2">
                  <p className="line-clamp-2 text-xs font-semibold leading-tight text-room-text">
                    {book.title}
                  </p>
                  {(book.author ?? book.author_name?.[0]) && (
                    <p className="truncate text-xs text-room-muted">
                      {book.author ?? book.author_name?.[0]}
                    </p>
                  )}
                  {(book.first_publish_year || book.pageCount) && (
                    <p className="text-[11px] text-room-muted">
                      {[book.first_publish_year, book.pageCount ? `${book.pageCount}p` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}

                  <Button
                    variant={state === 'added' || state === 'owned' ? 'soft' : 'filled'}
                    color={state === 'added' ? 'success' : state === 'owned' ? 'grey' : 'primary'}
                    size="xs"
                    className="mt-auto w-full"
                    loading={state === 'adding'}
                    disabled={state === 'added' || state === 'owned'}
                    onClick={() => addBook(book)}
                  >
                    {state === 'added'
                      ? '✓ Added'
                      : state === 'owned'
                        ? 'Already in collection'
                        : '＋ Add'}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
