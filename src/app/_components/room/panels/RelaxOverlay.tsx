'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import { ambientAudio } from '@/lib/ambient-audio'
import { getApiErrorMessage, patchJson, postJson } from '@/lib/api'
import { useGet } from '@/hooks/useGet'
import { useTheme } from '../../ThemeContext'
import { formatClock, getLocalDateString, useSanctuary } from '../SanctuaryContext'
import { RelaxCanvas, type RitualBurst } from './RelaxCanvas'
import type { WhisperEntry, WhisperEntryKind } from './WhisperLanternPanel'

const ECHOES_STORAGE_KEY = 'bookroom-relax-echoes'
const ECHOES_SYNC_EVENT = 'bookroom-relax-echoes-sync'

const BREATH_CYCLES = 3
const INHALE_MS = 4000
const HOLD_MS = 4000
const EXHALE_MS = 6000
const CYCLE_MS = INHALE_MS + HOLD_MS + EXHALE_MS
const TOTAL_HUSH_MS = BREATH_CYCLES * CYCLE_MS

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const FALLBACK_ECHOES = [
  { id: 'fallback-1', content: 'Books wait patiently for the right moment to be opened.', bookTitle: 'Bookroom' },
  { id: 'fallback-2', content: 'Even a short reading session is time well spent.', bookTitle: 'Bookroom' },
  { id: 'fallback-3', content: 'The room is quiet, but the stories are alive.', bookTitle: 'Bookroom' },
]

type RelaxBook = {
  id: string
  title: string
  author: string | null
  coverUrl: string | null
  status: string
  currentPage: number | null
  pageCount: number | null
}

type RelaxResponse = {
  books: RelaxBook[]
  echoes: WhisperEntry[]
  todayMinutes: number
  todaySessions: number
}

const subscribeEchoesPref = (onStoreChange: () => void) => {
  window.addEventListener('storage', onStoreChange)
  window.addEventListener(ECHOES_SYNC_EVENT, onStoreChange)
  return () => {
    window.removeEventListener('storage', onStoreChange)
    window.removeEventListener(ECHOES_SYNC_EVENT, onStoreChange)
  }
}

const getEchoesPref = () => {
  try {
    return localStorage.getItem(ECHOES_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

const setEchoesPref = (enabled: boolean) => {
  try {
    localStorage.setItem(ECHOES_STORAGE_KEY, enabled ? 'true' : 'false')
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(ECHOES_SYNC_EVENT))
}

const isEditableElement = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

type Props = {
  open: boolean
  onClose: () => void
}

export const RelaxOverlay = ({ open, onClose }: Props) => {
  const { isDark, toggleTheme } = useTheme()
  const {
    audioPlaying,
    isRainActive,
    toggleAudio,
    sessionStatus,
    sessionMode,
    targetMinutes,
    elapsedSeconds,
    sessionBook,
    pauseSession,
    resumeSession,
    finishSession,
    resetSession,
    pendingLeafBook,
    clearLeafRelease,
  } = useSanctuary()

  const [todayDate] = useState(() => getLocalDateString())
  const { data: relaxData, refetch: refetchRelax } = useGet<RelaxResponse>(
    open ? `/api/room/relax?date=${todayDate}` : null,
    undefined,
    ['books-updated', 'sessions-updated', 'entries-updated'],
  )

  const echoesEnabled = useSyncExternalStore(subscribeEchoesPref, getEchoesPref, () => false)

  const [weatherOverride, setWeatherOverride] = useState<boolean | null>(null)
  const [dimmed, setDimmed] = useState(false)
  const [bursts, setBursts] = useState<RitualBurst[]>([])
  const [toast, setToast] = useState<string | null>(null)

  const [hushActive, setHushActive] = useState(false)
  const [breathLabel, setBreathLabel] = useState('Breathe in…')
  const [breathCycle, setBreathCycle] = useState(1)
  const [breathPhaseProgress, setBreathPhaseProgress] = useState(0)

  const [slipOpen, setSlipOpen] = useState(false)
  const [whisperBookId, setWhisperBookId] = useState('')
  const [whisperKind, setWhisperKind] = useState<WhisperEntryKind>('QUOTE')
  const [whisperPage, setWhisperPage] = useState('')
  const [whisperText, setWhisperText] = useState('')
  const [whisperSaving, setWhisperSaving] = useState(false)
  const [whisperError, setWhisperError] = useState<string | null>(null)

  const [shortAfterglowOpen, setShortAfterglowOpen] = useState(false)
  const [afterglowPage, setAfterglowPage] = useState<string | null>(null)
  const [afterglowKind, setAfterglowKind] = useState<WhisperEntryKind>('QUOTE')
  const [afterglowNote, setAfterglowNote] = useState('')
  const [finishedBook, setFinishedBook] = useState(false)
  const [finishRating, setFinishRating] = useState<number | null>(null)
  const [finishFavorite, setFinishFavorite] = useState(false)
  const [afterglowSaving, setAfterglowSaving] = useState(false)
  const [afterglowError, setAfterglowError] = useState<string | null>(null)

  const [echoIndex, setEchoIndex] = useState(0)

  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const whisperBtnRef = useRef<HTMLButtonElement>(null)
  const hushBtnRef = useRef<HTMLButtonElement>(null)
  const whisperInputRef = useRef<HTMLTextAreaElement>(null)
  const afterglowFocusRef = useRef<HTMLButtonElement>(null)
  const returnRef = useRef<HTMLElement | null>(null)
  const burstIdRef = useRef(0)
  const toastTimerRef = useRef<number | null>(null)

  const showRain = weatherOverride !== null ? weatherOverride : isRainActive
  const showFireflies = isDark && !showRain
  const hasActiveSession = sessionStatus === 'running' || sessionStatus === 'paused'
  const showAfterglow = open && sessionStatus === 'checkin'
  const showShortAfterglow = open && shortAfterglowOpen && !showAfterglow
  const showWhisperSlip = open && slipOpen && !showAfterglow && !showShortAfterglow
  const showHush = open && hushActive && !showAfterglow && !showShortAfterglow && !showWhisperSlip
  const showLeafBanner = open && pendingLeafBook !== null

  const clockSeconds =
    sessionMode === 'timer' ? Math.max(0, targetMinutes * 60 - elapsedSeconds) : elapsedSeconds

  const relaxBooks = relaxData?.books ?? []
  const resolvedWhisperBookId =
    whisperBookId && relaxBooks.some((b) => b.id === whisperBookId)
      ? whisperBookId
      : sessionBook?.id && relaxBooks.some((b) => b.id === sessionBook.id)
        ? sessionBook.id
        : (relaxBooks[0]?.id ?? sessionBook?.id ?? '')

  const effectiveAfterglowPage =
    afterglowPage !== null
      ? afterglowPage
      : sessionBook?.currentPage != null
        ? String(sessionBook.currentPage)
        : ''

  const echoPool =
    relaxData?.echoes && relaxData.echoes.length > 0
      ? relaxData.echoes.map((e) => ({ id: e.id, content: e.content, bookTitle: e.bookTitle }))
      : FALLBACK_ECHOES
  const currentEcho = echoPool[echoIndex % echoPool.length]
  const showEcho =
    open &&
    echoesEnabled &&
    !showHush &&
    !showLeafBanner &&
    !toast &&
    currentEcho !== undefined

  const spawnBurst = (kind: RitualBurst['kind']) => {
    burstIdRef.current += 1
    const next: RitualBurst = { id: burstIdRef.current, kind }
    setBursts((prev) => [...prev.slice(-11), next])
  }

  const showTemporaryToast = (message: string, durationMs = 2800) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, durationMs)
  }

  const resetAfterglowFields = () => {
    setAfterglowPage(null)
    setAfterglowKind('QUOTE')
    setAfterglowNote('')
    setFinishedBook(false)
    setFinishRating(null)
    setFinishFavorite(false)
    setAfterglowError(null)
  }

  const startArrivalHush = () => {
    setSlipOpen(false)
    setShortAfterglowOpen(false)
    setBreathCycle(1)
    setBreathLabel('Breathe in…')
    setBreathPhaseProgress(0)
    setHushActive(true)
  }

  const stopArrivalHush = (focusBtn = false) => {
    setHushActive(false)
    setBreathPhaseProgress(0)
    if (focusBtn) {
      window.setTimeout(() => (hushBtnRef.current ?? closeRef.current)?.focus(), 0)
    }
  }

  const openWhisperSlip = () => {
    setHushActive(false)
    setWhisperError(null)
    setSlipOpen(true)
  }

  const closeWhisperSlip = () => {
    setSlipOpen(false)
    setWhisperError(null)
    window.setTimeout(() => (whisperBtnRef.current ?? closeRef.current)?.focus(), 0)
  }

  const handleFinishSessionClick = () => {
    if (elapsedSeconds < 60) {
      finishSession()
      setHushActive(false)
      setSlipOpen(false)
      setShortAfterglowOpen(true)
      return
    }
    setHushActive(false)
    setSlipOpen(false)
    resetAfterglowFields()
    finishSession()
  }

  const handleClose = () => {
    setHushActive(false)
    setBreathPhaseProgress(0)
    setSlipOpen(false)
    setShortAfterglowOpen(false)
    setWhisperError(null)
    if (pendingLeafBook) clearLeafRelease()
    onClose()
  }

  useEffect(() => {
    if (!open) return
    returnRef.current = document.activeElement as HTMLElement | null
    closeRef.current?.focus()

    let idleTimer: number | null = window.setTimeout(() => setDimmed(true), 4500)
    const wakeBar = () => {
      setDimmed(false)
      if (idleTimer) window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => setDimmed(true), 4500)
    }

    const dialogEl = dialogRef.current
    window.addEventListener('pointermove', wakeBar)
    window.addEventListener('keydown', wakeBar)
    dialogEl?.addEventListener('focusin', wakeBar)

    return () => {
      if (idleTimer) window.clearTimeout(idleTimer)
      window.removeEventListener('pointermove', wakeBar)
      window.removeEventListener('keydown', wakeBar)
      dialogEl?.removeEventListener('focusin', wakeBar)
      returnRef.current?.focus()
    }
  }, [open])

  useEffect(() => {
    if (!open) return

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        )
        if (focusables.length === 0) {
          e.preventDefault()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement as HTMLElement | null
        const inside = active ? dialogRef.current.contains(active) : false

        if (e.shiftKey) {
          if (!inside || active === first) {
            e.preventDefault()
            last.focus()
          }
        } else if (!inside || active === last) {
          e.preventDefault()
          first.focus()
        }
        return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        if (showHush) {
          setHushActive(false)
          setBreathPhaseProgress(0)
          ;(hushBtnRef.current ?? closeRef.current)?.focus()
          return
        }
        if (showWhisperSlip) {
          setSlipOpen(false)
          setWhisperError(null)
          ;(whisperBtnRef.current ?? closeRef.current)?.focus()
          return
        }
        if (showShortAfterglow) {
          setShortAfterglowOpen(false)
          closeRef.current?.focus()
          return
        }
        if (showAfterglow) {
          resetAfterglowFields()
          resetSession()
          closeRef.current?.focus()
          return
        }
        if (pendingLeafBook) clearLeafRelease()
        onClose()
        return
      }

      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key === 'n' || e.key === 'N') &&
        !isEditableElement(e.target) &&
        !showAfterglow &&
        !showShortAfterglow
      ) {
        e.preventDefault()
        setHushActive(false)
        setWhisperError(null)
        setSlipOpen(true)
      }
    }

    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [
    open,
    onClose,
    showHush,
    showWhisperSlip,
    showShortAfterglow,
    showAfterglow,
    pendingLeafBook,
    clearLeafRelease,
    resetSession,
  ])

  useEffect(() => {
    if (!showWhisperSlip) return
    const id = window.setTimeout(() => whisperInputRef.current?.focus(), 0)
    return () => window.clearTimeout(id)
  }, [showWhisperSlip])

  useEffect(() => {
    if (!showAfterglow && !showShortAfterglow) return
    const id = window.setTimeout(() => afterglowFocusRef.current?.focus(), 0)
    return () => window.clearTimeout(id)
  }, [showAfterglow, showShortAfterglow])

  useEffect(() => {
    if (!showHush) return
    const startedAt = Date.now()
    let lastInhaleCycle = -1

    const step = () => {
      const elapsed = Date.now() - startedAt
      if (elapsed >= TOTAL_HUSH_MS) {
        setBreathPhaseProgress(0)
        setHushActive(false)
        return
      }
      const cycleIdx = Math.floor(elapsed / CYCLE_MS)
      const inCycle = elapsed % CYCLE_MS

      if (cycleIdx !== lastInhaleCycle) {
        lastInhaleCycle = cycleIdx
        setBreathCycle(cycleIdx + 1)
        ambientAudio.playBreezeSwell(4.5)
      }

      if (inCycle < INHALE_MS) {
        setBreathLabel('Breathe in…')
        setBreathPhaseProgress(inCycle / INHALE_MS)
      } else if (inCycle < INHALE_MS + HOLD_MS) {
        setBreathLabel('Hold gently…')
        setBreathPhaseProgress(1)
      } else {
        setBreathLabel('Let the day go…')
        setBreathPhaseProgress(1 - (inCycle - INHALE_MS - HOLD_MS) / EXHALE_MS)
      }
    }

    const initialTimer = window.setTimeout(step, 0)
    const interval = window.setInterval(step, 60)
    return () => {
      window.clearTimeout(initialTimer)
      window.clearInterval(interval)
    }
  }, [showHush])

  useEffect(() => {
    if (!open || !echoesEnabled) return
    const id = window.setInterval(() => {
      setEchoIndex((prev) => prev + 1)
    }, 60000)
    return () => window.clearInterval(id)
  }, [open, echoesEnabled])

  useEffect(() => {
    if (!open || !pendingLeafBook) return
    const burstTimer = window.setTimeout(() => {
      ambientAudio.playLeafBreeze()
      spawnBurst('leaf')
    }, 0)
    const doneTimer = window.setTimeout(() => {
      clearLeafRelease()
    }, 7000)
    return () => {
      window.clearTimeout(burstTimer)
      window.clearTimeout(doneTimer)
    }
  }, [open, pendingLeafBook, clearLeafRelease])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const submitWhisper = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const trimmed = whisperText.trim()
    if (!resolvedWhisperBookId) {
      setWhisperError('Add a book to your shelf first')
      return
    }
    if (!trimmed) {
      setWhisperError('Write a passage or thought to release')
      return
    }
    setWhisperSaving(true)
    setWhisperError(null)
    try {
      const parsedPage = whisperPage.trim() ? Number(whisperPage.trim()) : null
      await postJson('/api/room/entries', {
        userBookId: resolvedWhisperBookId,
        kind: whisperKind,
        content: trimmed,
        page: parsedPage,
        updateCurrentPage: true,
      })
      spawnBurst('firefly')
      ambientAudio.playFireflyChime()
      setWhisperText('')
      setWhisperPage('')
      setSlipOpen(false)
      showTemporaryToast('Released to your Whisper Lantern', 2600)
      refetchRelax()
      window.dispatchEvent(new CustomEvent('entries-updated'))
      window.dispatchEvent(new CustomEvent('books-updated'))
      window.setTimeout(() => (whisperBtnRef.current ?? closeRef.current)?.focus(), 0)
    } catch (err) {
      setWhisperError(getApiErrorMessage(err, 'Could not save whisper'))
    } finally {
      setWhisperSaving(false)
    }
  }

  const submitAfterglow = async (e: React.FormEvent) => {
    e.preventDefault()
    setAfterglowSaving(true)
    setAfterglowError(null)
    try {
      const parsedPage = effectiveAfterglowPage.trim() ? Number(effectiveAfterglowPage.trim()) : null
      const trimmedNote = afterglowNote.trim()
      const mins = Math.max(1, Math.round(elapsedSeconds / 60))

      await postJson('/api/room/sessions', {
        userBookId: sessionBook?.id ?? null,
        durationSeconds: Math.max(60, elapsedSeconds),
        sessionDate: getLocalDateString(),
        currentPage: parsedPage,
        quickNote: trimmedNote || null,
        entryKind: afterglowKind,
      })

      if (trimmedNote) {
        spawnBurst('firefly')
      }

      if (finishedBook && sessionBook) {
        await patchJson(`/api/books/${sessionBook.id}`, {
          status: 'COMPLETED',
          finishedAt: getLocalDateString(),
          ...(finishRating !== null ? { rating: finishRating } : {}),
          ...(finishFavorite ? { favorite: true } : {}),
        })
        spawnBurst('lantern')
        ambientAudio.playLanternChime()
        showTemporaryToast(`A warm lantern rises for “${sessionBook.title}”.`, 4200)
      } else {
        if (trimmedNote) {
          ambientAudio.playFireflyChime()
        }
        showTemporaryToast(
          `Saved ${mins} quiet minute${mins === 1 ? '' : 's'} to your room.`,
          3000,
        )
      }

      resetAfterglowFields()
      resetSession()
      refetchRelax()
      window.dispatchEvent(new CustomEvent('sessions-updated'))
      window.dispatchEvent(new CustomEvent('books-updated'))
      window.dispatchEvent(new CustomEvent('entries-updated'))
      window.setTimeout(() => closeRef.current?.focus(), 0)
    } catch (err) {
      setAfterglowError(getApiErrorMessage(err, 'Could not save reading session'))
    } finally {
      setAfterglowSaving(false)
    }
  }

  if (!open) return null

  const isBarDimmed =
    dimmed && !showWhisperSlip && !showAfterglow && !showShortAfterglow && !showHush
  const savoredMinutes = Math.max(1, Math.round(elapsedSeconds / 60))

  return (
    <div
      ref={dialogRef}
      className="relax-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Window reading sanctuary"
    >
      <div className="relax-stage">
        <Image
          className="room-bg"
          src="/room-relax-day.png"
          alt="View outside the cozy study window during the day"
          fill
          sizes="100vw"
          draggable={false}
          unoptimized
        />
        <Image
          className="room-bg room-bg--night"
          src="/room-relax-night.png"
          alt="Starry night view outside the cozy study window"
          fill
          sizes="100vw"
          draggable={false}
          unoptimized
        />
        <RelaxCanvas
          isDark={isDark}
          showRain={showRain}
          showFireflies={showFireflies}
          breathingActive={showHush}
          breathPhaseProgress={breathPhaseProgress}
          bursts={bursts}
        />
      </div>

      {showLeafBanner && pendingLeafBook && (
        <div className="relax-leaf-toast" role="status" aria-live="polite">
          Some stories belong to a different season — &ldquo;{pendingLeafBook.title}&rdquo; can wait without guilt.
        </div>
      )}

      {!showLeafBanner && toast && (
        <div className="relax-leaf-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {showEcho && currentEcho && (
        <aside className="relax-echo" aria-label="Reading echo">
          <p className="italic">&ldquo;{currentEcho.content}&rdquo;</p>
          <p className="mt-1 text-xs opacity-75">— {currentEcho.bookTitle}</p>
        </aside>
      )}

      {showHush && (
        <button
          type="button"
          className="relax-hush"
          onClick={() => stopArrivalHush(true)}
          aria-label="Arrival hush breathing guide — click or press Escape to skip"
        >
          <span className="block text-xs uppercase tracking-widest opacity-80">
            Breath {breathCycle} of {BREATH_CYCLES}
          </span>
          <span className="mt-1 block text-lg font-medium">{breathLabel}</span>
          <span className="mt-2 block text-xs italic opacity-85">
            Put the day down. One page is enough.
          </span>
          <span className="mt-2 block text-[11px] opacity-60">
            Click or press Esc to skip
          </span>
        </button>
      )}

      {showWhisperSlip && (
        <form className="relax-slip flex flex-col gap-3" onSubmit={submitWhisper}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-amber-200">
              Firefly Whisper
            </span>
            <button
              type="button"
              className="relax-sanctuary-btn"
              onClick={closeWhisperSlip}
              aria-label="Close whisper slip"
            >
              Esc
            </button>
          </div>

          {relaxBooks.length === 0 && !sessionBook ? (
            <p className="text-xs opacity-85">
              Add a book to your room first so whispers have a home in your lantern.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor="relax-whisper-book">
                  Book
                </label>
                <select
                  id="relax-whisper-book"
                  className="min-w-0 flex-1 rounded px-2.5 py-1.5 text-xs"
                  value={resolvedWhisperBookId}
                  onChange={(e) => setWhisperBookId(e.target.value)}
                >
                  {relaxBooks.length > 0 ? (
                    relaxBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))
                  ) : sessionBook ? (
                    <option value={sessionBook.id}>{sessionBook.title}</option>
                  ) : null}
                </select>

                <div className="flex gap-1" role="group" aria-label="Whisper kind">
                  <button
                    type="button"
                    className={`relax-sanctuary-btn${whisperKind === 'QUOTE' ? ' relax-sanctuary-btn--active' : ''}`}
                    aria-pressed={whisperKind === 'QUOTE'}
                    onClick={() => setWhisperKind('QUOTE')}
                  >
                    Quote
                  </button>
                  <button
                    type="button"
                    className={`relax-sanctuary-btn${whisperKind === 'NOTE' ? ' relax-sanctuary-btn--active' : ''}`}
                    aria-pressed={whisperKind === 'NOTE'}
                    onClick={() => setWhisperKind('NOTE')}
                  >
                    Thought
                  </button>
                </div>

                <label className="sr-only" htmlFor="relax-whisper-page">
                  Page number
                </label>
                <input
                  id="relax-whisper-page"
                  type="number"
                  min={0}
                  max={50000}
                  className="w-20 rounded px-2 py-1.5 text-xs"
                  value={whisperPage}
                  onChange={(e) => setWhisperPage(e.target.value)}
                  placeholder="Page #"
                />
              </div>

              <label className="sr-only" htmlFor="relax-whisper-text">
                {whisperKind === 'QUOTE' ? 'Quote passage' : 'Reading thought'}
              </label>
              <textarea
                ref={whisperInputRef}
                id="relax-whisper-text"
                rows={3}
                className="w-full resize-none rounded px-2.5 py-2 text-sm"
                value={whisperText}
                onChange={(e) => setWhisperText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault()
                    submitWhisper()
                  }
                }}
                placeholder={
                  whisperKind === 'QUOTE'
                    ? 'A line worth keeping from this page…'
                    : 'A quiet thought before turning the page…'
                }
              />

              {whisperError && (
                <p role="alert" className="text-xs text-rose-300">
                  {whisperError}
                </p>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] opacity-65">Ctrl/Cmd+Enter to release</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    className="relax-sanctuary-btn"
                    onClick={closeWhisperSlip}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="relax-sanctuary-btn relax-sanctuary-btn--active"
                    disabled={whisperSaving}
                  >
                    {whisperSaving ? 'Releasing…' : 'Release firefly'}
                  </button>
                </div>
              </div>
            </>
          )}
        </form>
      )}

      {showShortAfterglow && (
        <div className="relax-slip flex flex-col gap-3 text-center">
          <p className="text-sm font-medium text-amber-200">
            Even a short reading session is time well spent.
          </p>
          <div className="flex justify-center">
            <button
              ref={afterglowFocusRef}
              type="button"
              className="relax-sanctuary-btn relax-sanctuary-btn--active"
              onClick={() => {
                setShortAfterglowOpen(false)
                closeRef.current?.focus()
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {showAfterglow && (
        <form className="relax-slip flex flex-col gap-3" onSubmit={submitAfterglow}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-amber-200">
                {savoredMinutes} quiet minute{savoredMinutes === 1 ? '' : 's'} savored
              </p>
              {sessionBook && (
                <p className="text-xs opacity-80">{sessionBook.title}</p>
              )}
            </div>
            <button
              ref={afterglowFocusRef}
              type="button"
              className="relax-sanctuary-btn"
              onClick={() => {
                resetAfterglowFields()
                resetSession()
                closeRef.current?.focus()
              }}
            >
              Skip
            </button>
          </div>

          {sessionBook && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs opacity-85" htmlFor="relax-afterglow-page">
                  Stopped at page
                </label>
                <input
                  id="relax-afterglow-page"
                  type="number"
                  min={0}
                  max={50000}
                  className="w-24 rounded px-2 py-1 text-xs"
                  value={effectiveAfterglowPage}
                  onChange={(e) => setAfterglowPage(e.target.value)}
                  placeholder={
                    sessionBook.pageCount ? `of ${sessionBook.pageCount}` : 'Optional'
                  }
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs opacity-85">Firefly Whisper (optional)</span>
                  <div className="flex gap-1" role="group" aria-label="Afterglow whisper kind">
                    <button
                      type="button"
                      className={`relax-sanctuary-btn${afterglowKind === 'QUOTE' ? ' relax-sanctuary-btn--active' : ''}`}
                      aria-pressed={afterglowKind === 'QUOTE'}
                      onClick={() => setAfterglowKind('QUOTE')}
                    >
                      Quote
                    </button>
                    <button
                      type="button"
                      className={`relax-sanctuary-btn${afterglowKind === 'NOTE' ? ' relax-sanctuary-btn--active' : ''}`}
                      aria-pressed={afterglowKind === 'NOTE'}
                      onClick={() => setAfterglowKind('NOTE')}
                    >
                      Thought
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  className="w-full resize-none rounded px-2.5 py-1.5 text-xs"
                  value={afterglowNote}
                  onChange={(e) => setAfterglowNote(e.target.value)}
                  placeholder="A passage or feeling to carry with you…"
                  aria-label="Optional reading whisper"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={finishedBook}
                  onChange={(e) => setFinishedBook(e.target.checked)}
                />
                <span>Finished this book? Release a sky lantern</span>
              </label>

              {finishedBook && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200/20 px-2.5 py-2">
                  <div className="flex items-center gap-1" role="group" aria-label="Book rating">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={`relax-sanctuary-btn${finishRating !== null && star <= finishRating ? ' relax-sanctuary-btn--active' : ''}`}
                        aria-label={`Rate ${star} out of 5 stars`}
                        aria-pressed={finishRating === star}
                        onClick={() => setFinishRating((prev) => (prev === star ? null : star))}
                      >
                        ★
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className={`relax-sanctuary-btn${finishFavorite ? ' relax-sanctuary-btn--active' : ''}`}
                    aria-pressed={finishFavorite}
                    onClick={() => setFinishFavorite((prev) => !prev)}
                  >
                    {finishFavorite ? '♥ Favorited' : '♡ Favorite'}
                  </button>
                </div>
              )}
            </>
          )}

          {afterglowError && (
            <p role="alert" className="text-xs text-rose-300">
              {afterglowError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="relax-sanctuary-btn relax-sanctuary-btn--active"
              disabled={afterglowSaving}
            >
              {afterglowSaving
                ? 'Saving…'
                : finishedBook && sessionBook
                  ? 'Save & send lantern'
                  : 'Save session'}
            </button>
          </div>
        </form>
      )}

      <div
        className={`relax-sanctuary-bar${isBarDimmed || showHush ? ' relax-sanctuary-bar--dimmed' : ''}`}
      >
        {hasActiveSession && (
          <div className="flex flex-wrap items-center gap-1.5 pr-1 font-mono text-xs">
            <span className="font-bold text-amber-300">{formatClock(clockSeconds)}</span>
            {sessionBook && (
              <span className="max-w-32 truncate text-amber-100/85" title={sessionBook.title}>
                · {sessionBook.title}
              </span>
            )}
            <button
              type="button"
              className="relax-sanctuary-btn"
              onClick={sessionStatus === 'running' ? pauseSession : resumeSession}
            >
              {sessionStatus === 'running' ? 'Pause' : 'Resume'}
            </button>
            <button
              type="button"
              className="relax-sanctuary-btn"
              onClick={handleFinishSessionClick}
            >
              Finish
            </button>
          </div>
        )}

        <button
          ref={hushBtnRef}
          type="button"
          className={`relax-sanctuary-btn${showHush ? ' relax-sanctuary-btn--active' : ''}`}
          onClick={() => (showHush ? stopArrivalHush(false) : startArrivalHush())}
          aria-pressed={showHush}
        >
          <span aria-hidden="true">🌬</span>
          3 breaths
        </button>

        <button
          ref={whisperBtnRef}
          type="button"
          className={`relax-sanctuary-btn${showWhisperSlip ? ' relax-sanctuary-btn--active' : ''}`}
          onClick={() => (showWhisperSlip ? closeWhisperSlip() : openWhisperSlip())}
          aria-pressed={showWhisperSlip}
          title="Capture a quote or thought (N)"
        >
          <span aria-hidden="true">✨</span>
          Whisper
        </button>

        <button
          type="button"
          className={`relax-sanctuary-btn${echoesEnabled ? ' relax-sanctuary-btn--active' : ''}`}
          onClick={() => setEchoesPref(!echoesEnabled)}
          aria-pressed={echoesEnabled}
        >
          <span aria-hidden="true">☁</span>
          Echoes
        </button>

        <button
          type="button"
          className={`relax-sanctuary-btn${audioPlaying ? ' relax-sanctuary-btn--active' : ''}`}
          onClick={toggleAudio}
          aria-pressed={audioPlaying}
        >
          <span aria-hidden="true">{audioPlaying ? '♪' : '🔇'}</span>
          {audioPlaying ? 'Sound On' : 'Sound'}
        </button>

        <button
          type="button"
          className={`relax-sanctuary-btn${showRain ? ' relax-sanctuary-btn--active' : ''}`}
          onClick={() => setWeatherOverride(!showRain)}
          aria-pressed={showRain}
        >
          <span aria-hidden="true">{showRain ? '🌧' : isDark ? '✨' : '☁️'}</span>
          {showRain ? 'Rain' : isDark ? 'Stars' : 'Clear'}
        </button>

        <button
          type="button"
          className="relax-sanctuary-btn"
          onClick={toggleTheme}
        >
          <span aria-hidden="true">{isDark ? '☀️' : '🌙'}</span>
          {isDark ? 'Day' : 'Night'}
        </button>

        <button
          ref={closeRef}
          type="button"
          className="relax-sanctuary-btn"
          onClick={handleClose}
        >
          Return (Esc)
        </button>
      </div>
    </div>
  )
}
