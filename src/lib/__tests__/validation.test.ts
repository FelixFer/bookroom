import {
  isValidName,
  isValidPassword,
  MAX_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  NAME_INVALID,
  normalizeEmail,
  normalizeName,
  PASSWORD_TOO_SHORT,
} from '@/lib/validation'
import { describe, expect, it } from 'vitest'

describe('validation helpers', () => {
  it('normalizes email values', () => {
    expect(normalizeEmail('  Alice@Example.COM ')).toBe('alice@example.com')
    expect(normalizeEmail(null)).toBe('')
    expect(normalizeEmail(42)).toBe('')
  })

  it('normalizes names and non-string values', () => {
    expect(normalizeName('  Alice  ')).toBe('Alice')
    expect(normalizeName(undefined)).toBe('')
  })

  it('validates password length at the boundary', () => {
    expect(isValidPassword('a'.repeat(MIN_PASSWORD_LENGTH - 1))).toBe(false)
    expect(isValidPassword('a'.repeat(MIN_PASSWORD_LENGTH))).toBe(true)
    expect(PASSWORD_TOO_SHORT).toContain(String(MIN_PASSWORD_LENGTH))
  })

  it('accepts only alphanumeric names up to the maximum length', () => {
    expect(isValidName('a'.repeat(MAX_NAME_LENGTH))).toBe(true)
    expect(isValidName('a'.repeat(MAX_NAME_LENGTH + 1))).toBe(false)
    expect(isValidName('')).toBe(false)
    expect(isValidName('Alice Smith')).toBe(false)
    expect(isValidName('Alice!')).toBe(false)
    expect(isValidName('Алиса')).toBe(false)
    expect(NAME_INVALID).toContain(String(MAX_NAME_LENGTH))
  })
})
