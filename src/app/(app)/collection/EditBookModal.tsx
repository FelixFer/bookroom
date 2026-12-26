'use client'

import { useState } from 'react'
import { getJson, postJson, patchJson } from '@/lib/api'
import type { OpenLibSearchResult, UserBookItem } from '@/types/book'
import { DEFAULT_STATUS } from '@/types/book'
import { Button } from '@/app/_components/Button'
import { LoaderOverlay } from '@/app/_components/Loader'
import { BookCover } from '@/app/_components/BookCover'
import { TextField, FormError } from '@/app/_components/FormField'
import { StatusSelect, BookmarkSelect } from '@/app/_components/BookFormFields'
import { useSubmit } from '@/hooks/useSubmit'
import { RoomModal } from '@/app/_components/room/RoomModal'

type Props = {
  book: UserBookItem | 'new' | null;
  onClose: () => void;
  onSaved: (book: UserBookItem) => void;
};

const toDateInput = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '')

export const EditBookModal = ({ book, onClose, onSaved }: Props) => {
  const isNew = book === 'new'
  const isEdit = book !== null && book !== 'new'
  const open = book !== null

  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<OpenLibSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchNote, setSearchNote] = useState<string | null>(null)
  const [pickedMeta, setPickedMeta] = useState<{
    openLibraryKey?: string;
    isbn13?: string | null;
    publishedYear?: number;
    subjects?: string[];
  }>({})

  const [title, setTitle] = useState(isEdit ? book.title : '')
  const [author, setAuthor] = useState(isEdit ? (book.author ?? '') : '')
  const [coverUrl, setCoverUrl] = useState(isEdit ? (book.coverUrl ?? '') : '')
  const [pageCount, setPageCount] = useState(isEdit && book.pageCount ? String(book.pageCount) : '')
  const [currentPage, setCurrentPage] = useState(
    isEdit && book.currentPage != null ? String(book.currentPage) : '',
  )
  const [startedAt, setStartedAt] = useState(isEdit ? toDateInput(book.startedAt) : '')
  const [finishedAt, setFinishedAt] = useState(isEdit ? toDateInput(book.finishedAt) : '')
  const [status, setStatus] = useState<string>(isEdit ? book.status : DEFAULT_STATUS)
  const [rating, setRating] = useState<number | null>(isEdit ? book.rating : null)
  const [notes, setNotes] = useState(isEdit ? (book.notes ?? '') : '')
  const [favorite, setFavorite] = useState(isEdit ? book.favorite : false)
  const [bookmark, setBookmark] = useState<number | null>(isEdit ? (book.bookmarkSlot ?? null) : null)

  const runSearch = async () => {
    const q = searchQuery.trim()
    if (!q) return
    setSearching(true)
    setSearchNote(null)
    try {
      const data = await getJson<{ docs: OpenLibSearchResult[] }>(
        `/api/books/search?q=${encodeURIComponent(q)}`,
      )
      setSearchResults((data.docs ?? []).slice(0, 5))
      if (!data.docs?.length) setSearchNote('No matches found — fill in the details below.')
    } catch {
      setSearchNote('Could not reach Open Library — fill in the details below.')
    } finally {
      setSearching(false)
    }
  }

  const pickResult = (item: OpenLibSearchResult) => {
    setTitle(item.title)
    setAuthor(item.author ?? '')
    setCoverUrl(item.coverUrl ?? '')
    setPageCount(item.pageCount ? String(item.pageCount) : '')
    setPickedMeta({
      openLibraryKey: item.key,
      isbn13: item.isbn13,
      publishedYear: item.first_publish_year,
      subjects: item.subjects,
    })
    setSearchResults([])
  }

  const { handleSubmit, loading, error } = useSubmit(async () => {
    if (!title.trim()) throw new Error('Title is required')
    let result: UserBookItem
    if (book !== null && book !== 'new') {
      result = await patchJson<UserBookItem>(`/api/books/${book.id}`, {
        title: title.trim(),
        author: author.trim() || null,
        coverUrl: coverUrl.trim() || null,
        pageCount: pageCount.trim() ? Number(pageCount.trim()) : null,
        currentPage: currentPage.trim() ? Number(currentPage.trim()) : null,
        startedAt: startedAt || null,
        finishedAt: finishedAt || null,
        status,
        bookmarkSlot: bookmark,
        rating,
        notes: notes.trim() || null,
        favorite,
      })
    } else {
      result = await postJson<UserBookItem>('/api/books', {
        title: title.trim(),
        author: author.trim() || undefined,
        coverUrl: coverUrl.trim() || undefined,
        pageCount: pageCount.trim() ? Number(pageCount.trim()) : undefined,
        openLibraryKey: pickedMeta.openLibraryKey,
        isbn13: pickedMeta.isbn13 ?? undefined,
        publishedYear: pickedMeta.publishedYear,
        subjects: pickedMeta.subjects,
        status,
        bookmarkSlot: bookmark,
      })
    }
    onSaved(result)
    window.dispatchEvent(new CustomEvent('books-updated'))
    onClose()
  })

  if (!open) return null

  return (
    <RoomModal open={open} title={isNew ? 'ADD BOOK' : 'EDIT BOOK'} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {isNew && (
          <div className="flex flex-col gap-2 border-b border-amber-900/15 pb-3 dark:border-amber-200/15">
            <span className="text-xs font-semibold uppercase tracking-wider text-kanban-muted">
              Quick lookup (Open Library)
            </span>
            <div className="flex gap-2">
              <input
                className="form-input flex-1 text-sm"
                placeholder="Search title or author…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    runSearch()
                  }
                }}
              />
              <Button variant="soft" size="s" loading={searching} onClick={runSearch}>
                Find
              </Button>
            </div>
            {searchNote && <p className="text-xs text-kanban-muted">{searchNote}</p>}
            {searchResults.length > 0 && (
              <div className="flex flex-col gap-1.5 rounded border border-amber-900/20 p-1.5 dark:border-amber-200/20">
                {searchResults.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => pickResult(item)}
                    className="flex cursor-pointer items-center gap-2.5 rounded p-1.5 text-left transition hover:bg-amber-900/10 dark:hover:bg-amber-200/10"
                  >
                    <BookCover
                      coverUrl={item.coverUrl}
                      title={item.title}
                      className="h-11 w-8 shrink-0 rounded object-cover"
                      placeholderClassName="h-11 w-8 rounded bg-room-bg text-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-room-text">{item.title}</p>
                      <p className="truncate text-[11px] text-room-muted">
                        {item.author ?? 'Unknown author'}
                        {item.first_publish_year ? ` · ${item.first_publish_year}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <form className="flex flex-col gap-3.5" onSubmit={handleSubmit}>
          <TextField
            label={<p>Title <span className="text-red-500">*</span></p>}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. The Hobbit"
            required
          />

          <TextField
            label="Author"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="e.g. J.R.R. Tolkien"
          />

          <TextField
            label="Cover URL"
            type="url"
            value={coverUrl}
            onChange={(e) => setCoverUrl(e.target.value)}
            placeholder="https://…"
          />

          <div className="grid grid-cols-2 gap-3">
            {isEdit && (
              <TextField
                label="Current page"
                type="number"
                min={0}
                max={50000}
                value={currentPage}
                onChange={(e) => setCurrentPage(e.target.value)}
                placeholder="0"
              />
            )}
            <TextField
              label="Total pages"
              type="number"
              min={1}
              max={50000}
              value={pageCount}
              onChange={(e) => setPageCount(e.target.value)}
              placeholder="Optional"
            />
          </div>

          <StatusSelect value={status} onChange={setStatus} />

          <BookmarkSelect value={bookmark} onChange={setBookmark} />

          {isEdit && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Started"
                  type="date"
                  value={startedAt}
                  onChange={(e) => setStartedAt(e.target.value)}
                />
                <TextField
                  label="Finished"
                  type="date"
                  value={finishedAt}
                  onChange={(e) => setFinishedAt(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-sm text-kanban-muted">Rating</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="cursor-pointer text-xl leading-none"
                      onClick={() => setRating(rating === n ? null : n)}
                      aria-label={`${n} star`}
                    >
                      {n <= (rating ?? 0) ? '★' : '☆'}
                    </button>
                  ))}
                  {rating && (
                    <button
                      type="button"
                      className="ml-2 cursor-pointer text-xs text-kanban-muted underline"
                      onClick={() => setRating(null)}
                    >
                      clear
                    </button>
                  )}
                </div>
              </div>

              <label className="form-label">
                Notes
                <textarea
                  className="form-input min-h-20 resize-y"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Your thoughts…"
                />
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-kanban-muted">
                <input
                  type="checkbox"
                  checked={favorite}
                  onChange={(e) => setFavorite(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300"
                />
                Mark as favourite ⭐
              </label>
            </>
          )}

          <FormError error={error} />

          <div className="flex gap-3 pt-1">
            <Button type="submit" variant="filled" loading={loading} className="flex-1">
              {isNew ? 'Add book' : 'Save changes'}
            </Button>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
          </div>
          {loading && <LoaderOverlay />}
        </form>
      </div>
    </RoomModal>
  )
}
