'use client'

import { createContext, useContext, useEffect, useRef, useState } from 'react'
import {
  ambientAudio,
  DEFAULT_AMBIENT_MIX,
  type AmbientChannel,
  type AmbientMix,
} from '@/lib/ambient-audio'
import { getJson } from '@/lib/api'
import type { UserBookItem } from '@/types/book'

const MIX_STORAGE_KEY = 'bookroom-ambient-mix'
const SESSION_STORAGE_KEY = 'bookroom-active-session'
const MAX_STORED_AGE_MS = 24 * 60 * 60 * 1000
const MAX_ACCUMULATED_MS = 12 * 60 * 60 * 1000

export type SessionBook = {
  id: string
  title: string
  author: string | null
  coverUrl: string | null
  currentPage: number | null
  pageCount: number | null
}

export type LeafBook = {
  id: string
  title: string
}

export type SessionStatus = 'idle' | 'running' | 'paused' | 'checkin'
export type SessionMode = 'stopwatch' | 'timer'

type StoredSession = {
  status: Exclude<SessionStatus, 'idle'>
  mode: SessionMode
  targetMinutes: number
  startedAtMs: number | null
  accumulatedMs: number
  bookId: string | null
}

type SanctuaryContextValue = {
  mix: AmbientMix
  audioPlaying: boolean
  isRainActive: boolean
  toggleAudio: () => void
  setChannel: (channel: AmbientChannel, value: number) => void
  applyPreset: (mix: AmbientMix) => void
  sessionStatus: SessionStatus
  sessionMode: SessionMode
  targetMinutes: number
  elapsedSeconds: number
  sessionBook: SessionBook | null
  sessionBookId: string | null
  setSessionBook: (book: SessionBook | null) => void
  startSession: (opts: { mode: SessionMode; targetMinutes?: number; book?: SessionBook | null }) => void
  pauseSession: () => void
  resumeSession: () => void
  finishSession: () => void
  resetSession: () => void
  clearSessionStorage: () => void
  pendingLeafBook: LeafBook | null
  triggerLeafRelease: (book: LeafBook) => void
  clearLeafRelease: () => void
  openRelax: () => void
  openSessionDrawer: () => void
}

const SanctuaryContext = createContext<SanctuaryContextValue | null>(null)

export const useSanctuary = () => {
  const ctx = useContext(SanctuaryContext)
  if (!ctx) throw new Error('useSanctuary must be used inside SanctuaryProvider')
  return ctx
}

export const formatClock = (totalSeconds: number) => {
  const clamped = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(clamped / 3600)
  const mins = Math.floor((clamped % 3600) / 60)
  const secs = clamped % 60
  const mm = String(mins).padStart(2, '0')
  const ss = String(secs).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

export const getLocalDateString = (date = new Date()) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const writeStoredSession = (data: StoredSession) => {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

const removeStoredSession = () => {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage access errors
  }
}

const readStoredSession = (): StoredSession | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredSession>
    if (
      parsed.status !== 'running' &&
      parsed.status !== 'paused' &&
      parsed.status !== 'checkin'
    ) {
      return null
    }
    if (parsed.mode !== 'stopwatch' && parsed.mode !== 'timer') return null
    if (
      typeof parsed.targetMinutes !== 'number' ||
      !Number.isFinite(parsed.targetMinutes) ||
      parsed.targetMinutes < 1 ||
      parsed.targetMinutes > 720
    ) {
      return null
    }
    if (
      typeof parsed.accumulatedMs !== 'number' ||
      !Number.isFinite(parsed.accumulatedMs) ||
      parsed.accumulatedMs < 0 ||
      parsed.accumulatedMs > MAX_ACCUMULATED_MS
    ) {
      return null
    }
    const startedAtMs =
      parsed.startedAtMs === null || parsed.startedAtMs === undefined
        ? null
        : typeof parsed.startedAtMs === 'number' && Number.isFinite(parsed.startedAtMs) && parsed.startedAtMs > 0
          ? parsed.startedAtMs
          : null
    if (parsed.status === 'running') {
      if (startedAtMs === null || Date.now() - startedAtMs > MAX_STORED_AGE_MS) {
        return null
      }
    }
    const bookId =
      typeof parsed.bookId === 'string' && parsed.bookId.trim().length > 0
        ? parsed.bookId.trim()
        : null
    return {
      status: parsed.status,
      mode: parsed.mode,
      targetMinutes: Math.round(parsed.targetMinutes),
      startedAtMs,
      accumulatedMs: parsed.accumulatedMs,
      bookId,
    }
  } catch {
    return null
  }
}

type ProviderProps = {
  children: React.ReactNode
  onOpenRelax?: () => void
  onOpenSessionDrawer?: () => void
}

export const SanctuaryProvider = ({
  children,
  onOpenRelax,
  onOpenSessionDrawer,
}: ProviderProps) => {
  const [mix, setMix] = useState<AmbientMix>(DEFAULT_AMBIENT_MIX)
  const [audioPlaying, setAudioPlaying] = useState(false)

  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('idle')
  const [sessionMode, setSessionMode] = useState<SessionMode>('timer')
  const [targetMinutes, setTargetMinutes] = useState(25)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [sessionBook, setSessionBookState] = useState<SessionBook | null>(null)
  const [sessionBookId, setSessionBookId] = useState<string | null>(null)
  const [pendingLeafBook, setPendingLeafBook] = useState<LeafBook | null>(null)

  const accumulatedMsRef = useRef(0)
  const startedAtMsRef = useRef<number | null>(null)
  const sessionBookIdRef = useRef<string | null>(null)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(MIX_STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<AmbientMix>
      const clamp = (v: unknown, fallback: number) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMix({
        rain: clamp(parsed.rain, DEFAULT_AMBIENT_MIX.rain),
        hearth: clamp(parsed.hearth, DEFAULT_AMBIENT_MIX.hearth),
        night: clamp(parsed.night, DEFAULT_AMBIENT_MIX.night),
      })
    } catch {
      // Ignore malformed stored mix
    }
  }, [])

  useEffect(() => {
    const stored = readStoredSession()
    if (!stored) return

    let nextStatus: Exclude<SessionStatus, 'idle'> = stored.status
    let nextAccumulatedMs = stored.accumulatedMs
    let nextStartedAtMs = stored.startedAtMs
    let nextElapsed = Math.floor(stored.accumulatedMs / 1000)

    if (stored.status === 'running' && stored.startedAtMs !== null) {
      const totalMs = stored.accumulatedMs + Math.max(0, Date.now() - stored.startedAtMs)
      const secs = Math.floor(totalMs / 1000)
      if (stored.mode === 'timer' && secs >= stored.targetMinutes * 60) {
        nextStatus = 'checkin'
        nextElapsed = stored.targetMinutes * 60
        nextAccumulatedMs = nextElapsed * 1000
        nextStartedAtMs = null
        writeStoredSession({
          status: 'checkin',
          mode: stored.mode,
          targetMinutes: stored.targetMinutes,
          startedAtMs: null,
          accumulatedMs: nextAccumulatedMs,
          bookId: stored.bookId,
        })
      } else {
        nextElapsed = secs
      }
    }

    accumulatedMsRef.current = nextAccumulatedMs
    startedAtMsRef.current = nextStartedAtMs
    sessionBookIdRef.current = stored.bookId

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessionMode(stored.mode)
    setTargetMinutes(stored.targetMinutes)
    setElapsedSeconds(nextElapsed)
    setSessionStatus(nextStatus)
    setSessionBookId(stored.bookId)

    if (!stored.bookId) return

    const controller = new AbortController()
    const targetBookId = stored.bookId
    getJson<{ books: UserBookItem[] }>('/api/room/books', { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted || sessionBookIdRef.current !== targetBookId) return
        const found = res.books.find((b) => b.id === targetBookId)
        if (found) {
          setSessionBookState({
            id: found.id,
            title: found.title,
            author: found.author,
            coverUrl: found.coverUrl,
            currentPage: found.currentPage,
            pageCount: found.pageCount,
          })
        }
      })
      .catch(() => {})

    return () => controller.abort()
  }, [])

  useEffect(() => {
    ambientAudio.apply(audioPlaying, mix).catch(() => {})
  }, [audioPlaying, mix])

  useEffect(() => {
    return () => {
      ambientAudio.apply(false, DEFAULT_AMBIENT_MIX).catch(() => {})
    }
  }, [])

  useEffect(() => {
    if (sessionStatus !== 'running') return
    const tick = () => {
      const now = Date.now()
      const totalMs =
        accumulatedMsRef.current + (startedAtMsRef.current ? now - startedAtMsRef.current : 0)
      const secs = Math.floor(totalMs / 1000)
      if (sessionMode === 'timer' && secs >= targetMinutes * 60) {
        const finalSecs = targetMinutes * 60
        accumulatedMsRef.current = finalSecs * 1000
        startedAtMsRef.current = null
        setElapsedSeconds(finalSecs)
        setSessionStatus('checkin')
        writeStoredSession({
          status: 'checkin',
          mode: sessionMode,
          targetMinutes,
          startedAtMs: null,
          accumulatedMs: finalSecs * 1000,
          bookId: sessionBookIdRef.current,
        })
        ambientAudio.playGentleChime()
        return
      }
      setElapsedSeconds(secs)
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [sessionStatus, sessionMode, targetMinutes])

  const persistMix = (next: AmbientMix) => {
    try {
      localStorage.setItem(MIX_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage quota issues
    }
  }

  const setChannel = (channel: AmbientChannel, value: number) => {
    const clamped = Math.min(1, Math.max(0, value))
    setMix((prev) => {
      const next = { ...prev, [channel]: clamped }
      persistMix(next)
      return next
    })
    if (clamped > 0 && !audioPlaying) {
      setAudioPlaying(true)
    }
  }

  const applyPreset = (presetMix: AmbientMix) => {
    setMix(presetMix)
    persistMix(presetMix)
    setAudioPlaying(true)
  }

  const toggleAudio = () => {
    setAudioPlaying((prev) => {
      const next = !prev
      if (next && mix.rain === 0 && mix.hearth === 0 && mix.night === 0) {
        setMix(DEFAULT_AMBIENT_MIX)
        persistMix(DEFAULT_AMBIENT_MIX)
      }
      return next
    })
  }

  const setSessionBook = (book: SessionBook | null) => {
    const nextBookId = book?.id ?? null
    sessionBookIdRef.current = nextBookId
    setSessionBookState(book)
    setSessionBookId(nextBookId)
    if (sessionStatus !== 'idle') {
      writeStoredSession({
        status: sessionStatus,
        mode: sessionMode,
        targetMinutes,
        startedAtMs: startedAtMsRef.current,
        accumulatedMs: accumulatedMsRef.current,
        bookId: nextBookId,
      })
    }
  }

  const startSession = (opts: {
    mode: SessionMode
    targetMinutes?: number
    book?: SessionBook | null
  }) => {
    const nextMode = opts.mode
    const nextTarget = opts.targetMinutes ?? targetMinutes
    const nextBookId =
      opts.book !== undefined ? (opts.book?.id ?? null) : sessionBookIdRef.current

    setSessionMode(nextMode)
    if (opts.targetMinutes) setTargetMinutes(nextTarget)
    if (opts.book !== undefined) {
      sessionBookIdRef.current = nextBookId
      setSessionBookState(opts.book)
      setSessionBookId(nextBookId)
    }

    const now = Date.now()
    accumulatedMsRef.current = 0
    startedAtMsRef.current = now
    setElapsedSeconds(0)
    setSessionStatus('running')
    writeStoredSession({
      status: 'running',
      mode: nextMode,
      targetMinutes: nextTarget,
      startedAtMs: now,
      accumulatedMs: 0,
      bookId: nextBookId,
    })
  }

  const pauseSession = () => {
    if (sessionStatus !== 'running') return
    if (startedAtMsRef.current) {
      accumulatedMsRef.current += Date.now() - startedAtMsRef.current
      startedAtMsRef.current = null
    }
    setElapsedSeconds(Math.floor(accumulatedMsRef.current / 1000))
    setSessionStatus('paused')
    writeStoredSession({
      status: 'paused',
      mode: sessionMode,
      targetMinutes,
      startedAtMs: null,
      accumulatedMs: accumulatedMsRef.current,
      bookId: sessionBookIdRef.current,
    })
  }

  const resumeSession = () => {
    if (sessionStatus !== 'paused') return
    const now = Date.now()
    startedAtMsRef.current = now
    setSessionStatus('running')
    writeStoredSession({
      status: 'running',
      mode: sessionMode,
      targetMinutes,
      startedAtMs: now,
      accumulatedMs: accumulatedMsRef.current,
      bookId: sessionBookIdRef.current,
    })
  }

  const finishSession = () => {
    if (startedAtMsRef.current) {
      accumulatedMsRef.current += Date.now() - startedAtMsRef.current
      startedAtMsRef.current = null
    }
    const secs = Math.floor(accumulatedMsRef.current / 1000)
    setElapsedSeconds(secs)
    if (secs >= 60) {
      setSessionStatus('checkin')
      writeStoredSession({
        status: 'checkin',
        mode: sessionMode,
        targetMinutes,
        startedAtMs: null,
        accumulatedMs: accumulatedMsRef.current,
        bookId: sessionBookIdRef.current,
      })
    } else {
      setSessionStatus('idle')
      removeStoredSession()
    }
  }

  const resetSession = () => {
    accumulatedMsRef.current = 0
    startedAtMsRef.current = null
    setElapsedSeconds(0)
    setSessionStatus('idle')
    removeStoredSession()
  }

  const clearSessionStorage = () => {
    removeStoredSession()
  }

  const openRelax = () => {
    if (onOpenRelax) {
      onOpenRelax()
      return
    }
    window.dispatchEvent(new CustomEvent('open-relax'))
  }

  const openSessionDrawer = () => {
    if (onOpenSessionDrawer) {
      onOpenSessionDrawer()
      return
    }
    window.dispatchEvent(new CustomEvent('open-session-drawer'))
  }

  const triggerLeafRelease = (book: LeafBook) => {
    setPendingLeafBook(book)
    openRelax()
  }

  const clearLeafRelease = () => {
    setPendingLeafBook(null)
  }

  const isRainActive = audioPlaying && mix.rain > 0.05

  return (
    <SanctuaryContext.Provider
      value={{
        mix,
        audioPlaying,
        isRainActive,
        toggleAudio,
        setChannel,
        applyPreset,
        sessionStatus,
        sessionMode,
        targetMinutes,
        elapsedSeconds,
        sessionBook,
        sessionBookId,
        setSessionBook,
        startSession,
        pauseSession,
        resumeSession,
        finishSession,
        resetSession,
        clearSessionStorage,
        pendingLeafBook,
        triggerLeafRelease,
        clearLeafRelease,
        openRelax,
        openSessionDrawer,
      }}
    >
      {children}
    </SanctuaryContext.Provider>
  )
}
