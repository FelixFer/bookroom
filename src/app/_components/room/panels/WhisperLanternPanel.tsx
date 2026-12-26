'use client'

import { useState } from 'react'
import { deleteJson, getApiErrorMessage, postJson } from '@/lib/api'
import { useGet } from '@/hooks/useGet'
import { useSubmit } from '@/hooks/useSubmit'
import { BookCover } from '@/app/_components/BookCover'
import { Button } from '@/app/_components/Button'
import { EmptyState } from '@/app/_components/EmptyState'
import { FormError } from '@/app/_components/FormField'
import { LoaderOverlay } from '@/app/_components/Loader'
import type { UserBookItem } from '@/types/book'

export type WhisperEntryKind = 'QUOTE' | 'NOTE'

export type WhisperEntry = {
  id: string
  userBookId: string
  kind: WhisperEntryKind
  content: string
  page: number | null
  createdAt: string
  bookTitle: string
  bookAuthor: string | null
  bookCoverUrl: string | null
}

type FilterKind = 'ALL' | WhisperEntryKind

export const WhisperLanternPanel = () => {
  const {
    data: entries,
    loading,
    error: loadError,
    refetch,
  } = useGet<{ entries: WhisperEntry[] }, WhisperEntry[]>(
    '/api/room/entries',
    (res) => res.entries,
    ['entries-updated', 'books-updated', 'sessions-updated'],
  )

  const { data: books } = useGet<{ books: UserBookItem[] }, UserBookItem[]>(
    '/api/room/books',
    (res) => res.books,
    'books-updated',
  )

  const [composerOpen, setComposerOpen] = useState(false)
  const [selectedBookId, setSelectedBookId] = useState('')
  const [kind, setKind] = useState<WhisperEntryKind>('QUOTE')
  const [pageInput, setPageInput] = useState('')
  const [content, setContent] = useState('')
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const [filter, setFilter] = useState<FilterKind>('ALL')
  const [search, setSearch] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const bookList = books ?? []
  const defaultBook =
    bookList.find((b) => b.status === 'READING' || b.status === 'RE_READING') ??
    bookList[0] ??
    null
  const activeBookId =
    selectedBookId && bookList.some((b) => b.id === selectedBookId)
      ? selectedBookId
      : (defaultBook?.id ?? '')

  const {
    handleSubmit: saveWhisper,
    loading: saving,
    error: saveError,
    setError: setSaveError,
  } = useSubmit(async () => {
    const trimmed = content.trim()
    if (!activeBookId) {
      throw new Error('Pick a book from your shelf first')
    }
    if (!trimmed) {
      throw new Error('Write a passage or thought before saving')
    }
    const parsedPage = pageInput.trim() ? Number(pageInput.trim()) : null
    await postJson<{ entry: WhisperEntry }>('/api/room/entries', {
      userBookId: activeBookId,
      kind,
      content: trimmed,
      page: parsedPage,
      updateCurrentPage: true,
    })
    setContent('')
    setPageInput('')
    setComposerOpen(false)
    setSavedNotice('Gathered warmly inside your Whisper Lantern.')
    refetch()
    window.dispatchEvent(new CustomEvent('entries-updated'))
    if (parsedPage !== null) {
      window.dispatchEvent(new CustomEvent('books-updated'))
    }
  }, 'Could not save whisper')

  const handleDelete = async (entryId: string) => {
    setDeletingId(entryId)
    setDeleteError(null)
    try {
      await deleteJson(`/api/room/entries/${entryId}`)
      refetch()
      window.dispatchEvent(new CustomEvent('entries-updated'))
    } catch (err) {
      setDeleteError(getApiErrorMessage(err, 'Could not remove whisper'))
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) return <LoaderOverlay />

  const allEntries = entries ?? []
  const quoteCount = allEntries.filter((e) => e.kind === 'QUOTE').length
  const noteCount = allEntries.filter((e) => e.kind === 'NOTE').length

  const query = search.trim().toLowerCase()
  const filteredEntries = allEntries.filter((entry) => {
    if (filter !== 'ALL' && entry.kind !== filter) return false
    if (!query) return true
    return (
      entry.content.toLowerCase().includes(query) ||
      entry.bookTitle.toLowerCase().includes(query) ||
      (entry.bookAuthor?.toLowerCase().includes(query) ?? false)
    )
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-room-muted">
          Saved passages and quiet reflections from your reading.
        </p>
        <Button
          variant={composerOpen ? 'outline' : 'filled'}
          size="xs"
          onClick={() => {
            setComposerOpen((prev) => !prev)
            setSaveError(null)
            setSavedNotice(null)
          }}
        >
          {composerOpen ? 'Cancel' : '+ Add whisper'}
        </Button>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="panel-card--shelf text-center text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          {savedNotice}
        </div>
      )}

      {composerOpen && (
        <form className="panel-card--shelf flex flex-col gap-3" onSubmit={saveWhisper}>
          {bookList.length === 0 ? (
            <p className="text-xs text-room-muted">
              Add a book to your room first so your whispers have a home.
            </p>
          ) : (
            <>
              <label className="form-label">
                Book
                <select
                  className="form-input text-sm"
                  value={activeBookId}
                  onChange={(e) => setSelectedBookId(e.target.value)}
                >
                  {bookList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-1 flex-col gap-1">
                  <span className="text-xs font-medium text-room-muted">Kind</span>
                  <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Whisper kind">
                    <Button
                      variant={kind === 'QUOTE' ? 'filled' : 'outline'}
                      size="xs"
                      onClick={() => setKind('QUOTE')}
                    >
                      Quote
                    </Button>
                    <Button
                      variant={kind === 'NOTE' ? 'filled' : 'outline'}
                      size="xs"
                      onClick={() => setKind('NOTE')}
                    >
                      Thought
                    </Button>
                  </div>
                </div>

                <label className="form-label w-24">
                  Page #
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    className="form-input text-sm"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    placeholder="Optional"
                  />
                </label>
              </div>

              <label className="form-label">
                {kind === 'QUOTE' ? 'Passage' : 'Thought'}
                <textarea
                  className="form-input min-h-20 resize-y text-sm"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={
                    kind === 'QUOTE'
                      ? 'A line you want to keep…'
                      : 'A quiet feeling or reflection…'
                  }
                  required
                />
              </label>

              <FormError error={saveError} />

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    setComposerOpen(false)
                    setSaveError(null)
                  }}
                >
                  Close
                </Button>
                <Button type="submit" variant="filled" size="xs" loading={saving}>
                  Save whisper
                </Button>
              </div>
            </>
          )}
        </form>
      )}

      <FormError error={loadError ?? deleteError} />

      {allEntries.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Filter whispers">
            <Button
              variant={filter === 'ALL' ? 'filled' : 'soft'}
              size="xs"
              onClick={() => setFilter('ALL')}
            >
              All ({allEntries.length})
            </Button>
            <Button
              variant={filter === 'QUOTE' ? 'filled' : 'soft'}
              size="xs"
              onClick={() => setFilter('QUOTE')}
            >
              Quotes ({quoteCount})
            </Button>
            <Button
              variant={filter === 'NOTE' ? 'filled' : 'soft'}
              size="xs"
              onClick={() => setFilter('NOTE')}
            >
              Thoughts ({noteCount})
            </Button>
          </div>

          <div className="relative">
            <input
              type="search"
              className="form-input w-full text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search passages, thoughts, or books…"
              aria-label="Search whispers"
            />
          </div>
        </div>
      )}

      {allEntries.length === 0 ? (
        <EmptyState emoji="🏮">
          Quotes and thoughts you release as fireflies by the window gather warmly inside this lantern.
        </EmptyState>
      ) : filteredEntries.length === 0 ? (
        <div className="panel-card--shelf flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-xs text-room-muted">No whispers match your search right now.</p>
          <Button
            variant="soft"
            size="xs"
            onClick={() => {
              setFilter('ALL')
              setSearch('')
            }}
          >
            Show all whispers
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredEntries.map((entry) => {
            const isQuote = entry.kind === 'QUOTE'
            return (
              <article key={entry.id} className="panel-card--shelf flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={
                        isQuote
                          ? 'rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'
                          : 'rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-medium text-stone-700 dark:bg-stone-700/70 dark:text-stone-200'
                      }
                    >
                      {isQuote ? 'Quote' : 'Thought'}
                    </span>
                    {entry.page !== null && (
                      <span className="rounded-full bg-room-bg px-2 py-0.5 font-mono text-[11px] text-room-muted">
                        p. {entry.page}
                      </span>
                    )}
                  </div>

                  <time
                    dateTime={entry.createdAt}
                    className="text-[11px] text-room-muted"
                  >
                    {new Date(entry.createdAt).toLocaleDateString()}
                  </time>
                </div>

                {isQuote ? (
                  <blockquote className="border-l-2 border-amber-500/60 pl-3 text-sm leading-relaxed italic text-room-text whitespace-pre-wrap dark:border-amber-400/50">
                    &ldquo;{entry.content}&rdquo;
                  </blockquote>
                ) : (
                  <p className="text-sm leading-relaxed text-room-text whitespace-pre-wrap">
                    {entry.content}
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-black/5 pt-2 dark:border-white/10">
                  <div className="flex min-w-0 items-center gap-2">
                    <BookCover
                      coverUrl={entry.bookCoverUrl}
                      title={entry.bookTitle}
                      className="h-8 w-6 shrink-0 rounded-sm object-cover shadow-sm"
                      placeholderClassName="h-8 w-6 shrink-0 rounded-sm bg-room-bg text-xs"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-room-text">
                        {entry.bookTitle}
                      </p>
                      {entry.bookAuthor && (
                        <p className="truncate text-[11px] text-room-muted">
                          {entry.bookAuthor}
                        </p>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    color="danger"
                    size="xs"
                    loading={deletingId === entry.id}
                    aria-label={`Delete whisper from ${entry.bookTitle}`}
                    onClick={() => handleDelete(entry.id)}
                  >
                    Delete
                  </Button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
