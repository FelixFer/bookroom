'use client'

import { useState, useCallback } from 'react'
import { getApiErrorMessage, getJson } from '@/lib/api'
import { Button } from '@/app/_components/Button'
import { LoaderOverlay } from '@/app/_components/Loader'
import { BookCover } from '@/app/_components/BookCover'
import { FormError } from '@/app/_components/FormField'
import type { UserBookItem } from '@/types/book'

type Book = Pick<UserBookItem, 'id' | 'title' | 'author' | 'coverUrl' | 'status'>;

export const CatPanel = () => {
  const [book, setBook] = useState<Book | null | 'empty'>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const roll = useCallback(() => {
    setLoading(true)
    setError(null)
    getJson<{ book: Book | null }>('/api/room/random')
      .then((data) => setBook(data.book ?? 'empty'))
      .catch((err) => {
        console.error('Failed to pick a random book:', err)
        setError(getApiErrorMessage(err, 'The cat could not fetch a recommendation.'))
      })
      .finally(() => setLoading(false))
  }, [])

  return (
    <>
      <div className="flex flex-col items-center gap-6 pt-4 text-center">
        <p className="text-sm text-room-muted">
          🐱 The cat has a recommendation for you…
        </p>

        {book === null && (
          <Button variant="filled" onClick={roll} loading={loading}>
            Surprise me!
          </Button>
        )}

        <FormError error={error} />

        {book === 'empty' && (
          <p className="form-help">Your shelf is empty. Add some books first!</p>
        )}

        {book && book !== 'empty' && (
          <div className="flex flex-col items-center gap-4">
            <BookCover
              coverUrl={book.coverUrl}
              title={book.title}
              className="h-48 w-auto rounded-lg shadow-md object-cover"
            />
            <div>
              <p className="font-semibold text-room-text">
                {book.title}
              </p>
              {book.author && (
        <p className="text-sm text-room-muted">
                  {book.author}
                </p>
              )}
              <p className="mt-1 text-xs text-room-muted">
                {book.status.replaceAll('_', ' ')}
              </p>
            </div>
            <Button variant="outline" onClick={roll} loading={loading}>
              🎲 Roll again
            </Button>
          </div>
        )}
      </div>
      {loading && <LoaderOverlay />}
    </>
  )
}
