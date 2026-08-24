import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { generateResetToken, hashResetToken } from '@/lib/password-reset'

describe('password reset tokens', () => {
  it('generates distinct 64-character hexadecimal tokens', () => {
    const first = generateResetToken()
    const second = generateResetToken()

    expect(first).toMatch(/^[\da-f]{64}$/)
    expect(second).toMatch(/^[\da-f]{64}$/)
    expect(first).not.toBe(second)
  })

  it('hashes tokens deterministically with sha256', () => {
    const token = 'a'.repeat(64)
    const expected = crypto.createHash('sha256').update(token).digest('hex')

    expect(hashResetToken(token)).toBe(expected)
    expect(hashResetToken(token)).toBe(hashResetToken(token))
    expect(hashResetToken(token)).not.toBe(hashResetToken('b'.repeat(64)))
  })
})
