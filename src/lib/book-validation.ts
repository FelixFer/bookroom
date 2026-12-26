import { STATUS_ORDER } from '@/types/book'
import type { ReadingStatus } from '@/generated/prisma/enums'

const VALID_STATUSES = new Set<string>(STATUS_ORDER)

export const MAX_TITLE_LENGTH = 300
export const MAX_AUTHOR_LENGTH = 200
export const MAX_COVER_URL_LENGTH = 1000
export const MAX_NOTES_LENGTH = 5000
export const MAX_PAGE_NUMBER = 50000

type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string }

export const isValidStatus = (value: unknown): value is ReadingStatus =>
  typeof value === 'string' && VALID_STATUSES.has(value)

export const parseStatusList = (param: string | null): ReadingStatus[] | null => {
  if (!param) return []
  const parts = param.split(',').map((s) => s.trim()).filter(Boolean)
  if (parts.length === 0) return []
  for (const part of parts) {
    if (!isValidStatus(part)) return null
  }
  return parts as ReadingStatus[]
}

export const parseBookmarkSlot = (value: unknown): ValidationResult<number | null> => {
  if (value === null || value === undefined || value === '') return { ok: true, value: null }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    return { ok: false, error: 'Bookmark slot must be between 1 and 5' }
  }
  return { ok: true, value }
}

export const parseRating = (value: unknown): ValidationResult<number | null> => {
  if (value === null || value === undefined || value === '') return { ok: true, value: null }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    return { ok: false, error: 'Rating must be between 1 and 5' }
  }
  return { ok: true, value }
}

export const parseHttpsUrl = (value: unknown): ValidationResult<string | null> => {
  if (value === null || value === undefined) return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false, error: 'Cover URL must be a string' }
  const trimmed = value.trim()
  if (!trimmed) return { ok: true, value: null }
  if (trimmed.length > MAX_COVER_URL_LENGTH) {
    return { ok: false, error: 'Cover URL is too long' }
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Cover URL must start with https://' }
    }
    return { ok: true, value: parsed.toString() }
  } catch {
    return { ok: false, error: 'Invalid cover URL' }
  }
}

export const parsePageNumber = (
  value: unknown,
  label = 'Page number',
): ValidationResult<number | null> => {
  if (value === null || value === undefined || value === '') return { ok: true, value: null }
  const num = typeof value === 'string' ? Number(value) : value
  if (typeof num !== 'number' || !Number.isInteger(num) || num < 0 || num > MAX_PAGE_NUMBER) {
    return { ok: false, error: `${label} must be an integer between 0 and ${MAX_PAGE_NUMBER}` }
  }
  return { ok: true, value: num }
}

export const parsePublishedYear = (value: unknown): ValidationResult<number | null> => {
  if (value === null || value === undefined || value === '') return { ok: true, value: null }
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 3000) {
    return { ok: false, error: 'Published year is invalid' }
  }
  return { ok: true, value }
}

export const parseIsoDate = (value: unknown, label = 'Date'): ValidationResult<Date | null> => {
  if (value === null || value === undefined || value === '') return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false, error: `${label} must be a valid date` }
  const trimmed = value.trim()
  if (!trimmed) return { ok: true, value: null }
  const isoCandidate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T12:00:00.000Z` : trimmed
  const date = new Date(isoCandidate)
  if (Number.isNaN(date.getTime())) {
    return { ok: false, error: `${label} is invalid` }
  }
  return { ok: true, value: date }
}

export const parseSessionDate = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null
  const [y, m, d] = trimmed.split('-').map(Number)
  const check = new Date(Date.UTC(y, m - 1, d))
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null
  }
  return trimmed
}

export const normalizeNotes = (value: unknown): ValidationResult<string | null> => {
  if (value === null || value === undefined) return { ok: true, value: null }
  if (typeof value !== 'string') return { ok: false, error: 'Notes must be text' }
  const trimmed = value.trim()
  if (!trimmed) return { ok: true, value: null }
  if (trimmed.length > MAX_NOTES_LENGTH) {
    return { ok: false, error: `Notes must be ${MAX_NOTES_LENGTH} characters or fewer` }
  }
  return { ok: true, value: trimmed }
}

export const normalizeOpenLibraryKey = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^\/works\/OL\d+W$/.test(trimmed) ? trimmed : null
}

export const normalizeIsbn13 = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const digits = value.replaceAll(/[^0-9]/g, '')
  return /^97[89]\d{10}$/.test(digits) ? digits : null
}

export const extractIsbn13 = (isbns: unknown): string | null => {
  if (!Array.isArray(isbns)) return null
  for (const raw of isbns) {
    const clean = normalizeIsbn13(raw)
    if (clean) return clean
  }
  return null
}

export const normalizeSubjects = (subjects: unknown): string[] => {
  if (!Array.isArray(subjects)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of subjects) {
    if (typeof item !== 'string') continue
    const clean = item.trim().slice(0, 60)
    if (!clean) continue
    const lower = clean.toLowerCase()
    if (seen.has(lower)) continue
    seen.add(lower)
    out.push(clean)
    if (out.length >= 5) break
  }
  return out
}
