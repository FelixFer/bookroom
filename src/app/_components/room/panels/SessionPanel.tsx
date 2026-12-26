'use client'

import { useState } from 'react'
import { postJson } from '@/lib/api'
import { useGet } from '@/hooks/useGet'
import { useSubmit } from '@/hooks/useSubmit'
import {
  formatClock,
  getLocalDateString,
  useSanctuary,
  type SessionBook,
  type SessionMode,
} from '@/app/_components/room/SanctuaryContext'
import { Button } from '@/app/_components/Button'
import { BookCover } from '@/app/_components/BookCover'
import { FormError } from '@/app/_components/FormField'
import type { UserBookItem } from '@/types/book'

type SessionsResponse = {
  sessions: {
    id: string;
    durationSeconds: number;
    pagesRead: number | null;
    sessionDate: string;
    bookTitle: string | null;
  }[];
  totalMinutesThisYear: number;
  totalSessionsThisYear: number;
}

const TIMER_PRESETS = [15, 25, 45]

export const SessionPanel = () => {
  const {
    sessionStatus,
    sessionMode,
    targetMinutes,
    elapsedSeconds,
    sessionBook,
    setSessionBook,
    startSession,
    pauseSession,
    resumeSession,
    finishSession,
    resetSession,
    openRelax,
  } = useSanctuary()

  const { data: activeBooks } = useGet<{ books: UserBookItem[] }, UserBookItem[]>(
    '/api/room/books?status=READING,RE_READING',
    (res) => res.books,
    'books-updated',
  )

  const { data: history, refetch: refetchHistory } = useGet<SessionsResponse>(
    '/api/room/sessions',
    undefined,
    'sessions-updated',
  )

  const [pickedMode, setPickedMode] = useState<SessionMode>('timer')
  const [pickedMinutes, setPickedMinutes] = useState(25)
  const [stoppedPage, setStoppedPage] = useState('')
  const [quickNote, setQuickNote] = useState('')
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  const books = activeBooks ?? []
  const selectedBook: SessionBook | null =
    sessionBook ??
    (books[0]
      ? {
          id: books[0].id,
          title: books[0].title,
          author: books[0].author,
          coverUrl: books[0].coverUrl,
          currentPage: books[0].currentPage,
          pageCount: books[0].pageCount,
        }
      : null)

  const remainingSeconds =
    sessionMode === 'timer' ? Math.max(0, targetMinutes * 60 - elapsedSeconds) : elapsedSeconds

  const { handleSubmit: saveSession, loading: saving, error: saveError } = useSubmit(async () => {
    const parsedPage = stoppedPage.trim() ? Number(stoppedPage.trim()) : null
    await postJson('/api/room/sessions', {
      userBookId: sessionBook?.id ?? null,
      durationSeconds: Math.max(60, elapsedSeconds),
      sessionDate: getLocalDateString(),
      currentPage: parsedPage,
      quickNote: quickNote.trim() || null,
    })
    const mins = Math.max(1, Math.round(elapsedSeconds / 60))
    setSavedMessage(`Saved ${mins} quiet minute${mins === 1 ? '' : 's'} to your room.`)
    setStoppedPage('')
    setQuickNote('')
    resetSession()
    refetchHistory()
    window.dispatchEvent(new CustomEvent('books-updated'))
    window.dispatchEvent(new CustomEvent('sessions-updated'))
  }, 'Could not save reading session')

  const begin = (goWindow: boolean) => {
    setSavedMessage(null)
    if (selectedBook?.currentPage != null) {
      setStoppedPage(String(selectedBook.currentPage))
    } else {
      setStoppedPage('')
    }
    startSession({
      mode: pickedMode,
      targetMinutes: pickedMinutes,
      book: selectedBook,
    })
    if (goWindow) openRelax()
  }

  if (sessionStatus === 'checkin') {
    const mins = Math.max(1, Math.round(elapsedSeconds / 60))
    return (
      <form className="flex flex-col gap-4" onSubmit={saveSession}>
        <div className="panel-card--shelf text-center">
          <p className="text-2xl" aria-hidden="true">🍵</p>
          <p className="mt-1 text-base font-semibold text-room-text">
            {mins} minute{mins === 1 ? '' : 's'} well spent
          </p>
          {sessionBook && (
            <p className="text-xs text-room-muted">Reading {sessionBook.title}</p>
          )}
        </div>

        {sessionBook && (
          <label className="form-label">
            Where did you pause? (optional page)
            <input
              type="number"
              min={0}
              max={50000}
              className="form-input"
              value={stoppedPage}
              onChange={(e) => setStoppedPage(e.target.value)}
              placeholder={
                sessionBook.pageCount
                  ? `e.g. ${(sessionBook.currentPage ?? 0) + 15} of ${sessionBook.pageCount}`
                  : 'e.g. 42'
              }
            />
          </label>
        )}

        {sessionBook && (
          <label className="form-label">
            Jot a quick thought or line (optional)
            <textarea
              className="form-input min-h-20 resize-y"
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="A passage or feeling you want to remember…"
            />
          </label>
        )}

        <FormError error={saveError} />

        <div className="flex gap-2">
          <Button type="submit" variant="filled" loading={saving} className="flex-1">
            Save session
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setStoppedPage('')
              setQuickNote('')
              resetSession()
            }}
          >
            Skip
          </Button>
        </div>
      </form>
    )
  }

  if (sessionStatus === 'running' || sessionStatus === 'paused') {
    return (
      <div className="flex flex-col gap-4">
        <div className="panel-card--shelf flex flex-col items-center gap-2 py-6 text-center">
          <span className="text-xs font-semibold uppercase tracking-widest text-room-muted">
            {sessionMode === 'timer' ? 'Steeping' : 'Reading quietly'}
          </span>
          <p className="font-mono text-4xl font-bold tracking-wider text-room-text">
            {formatClock(remainingSeconds)}
          </p>
          {sessionBook ? (
            <div className="mt-2 flex items-center gap-2.5 text-left">
              <BookCover
                coverUrl={sessionBook.coverUrl}
                title={sessionBook.title}
                className="h-12 w-8 shrink-0 rounded object-cover shadow"
                placeholderClassName="h-12 w-8 rounded bg-room-bg text-sm"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-room-text">{sessionBook.title}</p>
                {sessionBook.currentPage != null && (
                  <p className="text-xs text-room-muted">
                    Page {sessionBook.currentPage}
                    {sessionBook.pageCount ? ` / ${sessionBook.pageCount}` : ''}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-room-muted">Quiet reading without a specific book</p>
          )}
        </div>

        <div className="flex gap-2">
          {sessionStatus === 'running' ? (
            <Button variant="outline" className="flex-1" onClick={pauseSession}>
              Pause
            </Button>
          ) : (
            <Button variant="filled" className="flex-1" onClick={resumeSession}>
              Resume
            </Button>
          )}
          <Button
            variant="filled"
            className="flex-1"
            onClick={() => {
              if (sessionBook?.currentPage != null && !stoppedPage) {
                setStoppedPage(String(sessionBook.currentPage))
              }
              finishSession()
            }}
          >
            Wrap up
          </Button>
        </div>

        <Button variant="soft" size="s" onClick={openRelax}>
          Look out the window while reading →
        </Button>

        {elapsedSeconds < 60 && (
          <p className="text-center text-[11px] text-room-muted">
            Sessions over 1 minute can be logged to your reading room.
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {savedMessage && (
        <div className="panel-card--shelf text-center text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {savedMessage}
        </div>
      )}

      <p className="text-xs text-room-muted">
        Steep a cup of tea and settle into a calm reading session. Even a short reading session is time well spent.
      </p>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-room-muted">
          Book for this session
        </span>
        {books.length > 0 ? (
          <select
            className="form-input text-sm"
            value={selectedBook?.id ?? ''}
            onChange={(e) => {
              const found = books.find((b) => b.id === e.target.value)
              setSessionBook(
                found
                  ? {
                      id: found.id,
                      title: found.title,
                      author: found.author,
                      coverUrl: found.coverUrl,
                      currentPage: found.currentPage,
                      pageCount: found.pageCount,
                    }
                  : null,
              )
            }}
            aria-label="Book for this reading session"
          >
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
            <option value="">Just reading (no specific book)</option>
          </select>
        ) : (
          <p className="panel-card--shelf text-xs text-room-muted">
            No books on your reading desk yet — you can still time a quiet session.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-room-muted">
          Pace
        </span>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={pickedMode === 'timer' ? 'filled' : 'outline'}
            size="s"
            onClick={() => setPickedMode('timer')}
          >
            Steep timer
          </Button>
          <Button
            variant={pickedMode === 'stopwatch' ? 'filled' : 'outline'}
            size="s"
            onClick={() => setPickedMode('stopwatch')}
          >
            Open stopwatch
          </Button>
        </div>

        {pickedMode === 'timer' && (
          <div className="grid grid-cols-3 gap-2 pt-1">
            {TIMER_PRESETS.map((m) => (
              <Button
                key={m}
                variant={pickedMinutes === m ? 'filled' : 'soft'}
                size="s"
                onClick={() => setPickedMinutes(m)}
              >
                {m} min
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 pt-1">
        <Button variant="filled" onClick={() => begin(false)}>
          Begin reading
        </Button>
        <Button variant="outline" size="s" onClick={() => begin(true)}>
          Begin &amp; look out the window
        </Button>
      </div>

      {history && history.totalSessionsThisYear > 0 && (
        <div className="panel-card--shelf flex items-center justify-between text-xs">
          <span className="text-room-muted">Savored this year</span>
          <span className="font-semibold text-room-text">
            {history.totalMinutesThisYear} min · {history.totalSessionsThisYear} session
            {history.totalSessionsThisYear === 1 ? '' : 's'}
          </span>
        </div>
      )}
    </div>
  )
}
