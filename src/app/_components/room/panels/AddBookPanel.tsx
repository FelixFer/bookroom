'use client'

import { useState } from 'react'
import { getJson, postJson } from '@/lib/api'
import { DEFAULT_STATUS, type OpenLibSearchResult } from '@/types/book'
import { Button } from '@/app/_components/Button'
import { LoaderOverlay } from '@/app/_components/Loader'
import { BookCover } from '@/app/_components/BookCover'
import { TextField, FormError } from '@/app/_components/FormField'
import { StatusSelect, BookmarkSelect } from '@/app/_components/BookFormFields'
import { useSubmit } from '@/hooks/useSubmit'

type Props = {
  onClose: () => void;
};

export const AddBookPanel = ({ onClose }: Props) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<OpenLibSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [pageCount, setPageCount] = useState('')
  const [pickedMeta, setPickedMeta] = useState<{
    openLibraryKey?: string;
    isbn13?: string | null;
    publishedYear?: number;
    subjects?: string[];
  }>({})
  const [status, setStatus] = useState<string>(DEFAULT_STATUS)
  const [bookmark, setBookmark] = useState<number | null>(null)
  const [success, setSuccess] = useState(false)

  const runSearch = async () => {
    const q = searchQuery.trim()
    if (!q) return
    setSearching(true)
    setSearchError(null)
    try {
      const data = await getJson<{ docs: OpenLibSearchResult[] }>(
        `/api/books/search?q=${encodeURIComponent(q)}`,
      )
      setSearchResults((data.docs ?? []).slice(0, 5))
      if (!data.docs?.length) setSearchError('No matches found — you can enter it manually below.')
    } catch {
      setSearchError('Could not reach Open Library — you can enter the book manually below.')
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
    await postJson('/api/books', {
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
    setSuccess(true)
    setTitle('')
    setAuthor('')
    setCoverUrl('')
    setPageCount('')
    setPickedMeta({})
    setSearchQuery('')
    setSearchResults([])
    setStatus(DEFAULT_STATUS)
    window.dispatchEvent(new CustomEvent('books-updated'))
  })

  if (success) {
    return (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <span className="text-4xl" aria-hidden="true">📚</span>
        <p className="text-sm font-medium text-room-text">
          Book added to your collection!
        </p>
        <div className="flex gap-3">
          <Button variant="filled" onClick={() => setSuccess(false)}>Add another</Button>
          <Button variant="outline" onClick={onClose}>Done</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-room-muted">
          Quick lookup (Open Library)
        </span>
        <div className="flex gap-2">
          <input
            className="form-input flex-1 text-sm"
            placeholder="Search title or author to auto-fill…"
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
        {searchError && <p className="text-xs text-room-muted">{searchError}</p>}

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
                    {item.pageCount ? ` · ${item.pageCount}p` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <form className="flex flex-col gap-3.5 border-t border-amber-900/15 pt-3 dark:border-amber-200/15" onSubmit={handleSubmit}>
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

        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Cover URL"
            type="url"
            value={coverUrl}
            onChange={(e) => setCoverUrl(e.target.value)}
            placeholder="https://…"
          />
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

        <FormError error={error} />

        <div className="flex gap-3">
          <Button type="submit" variant="filled" loading={loading} className="flex-1">
            Add book
          </Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </div>
        {loading && <LoaderOverlay />}
      </form>
    </div>
  )
}
