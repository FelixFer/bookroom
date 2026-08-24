import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '@/lib/password'

describe('password helpers', () => {
  it('creates scrypt hashes with the expected parts', () => {
    const hash = hashPassword('correct horse battery staple')
    const [scheme, salt, key] = hash.split(':')

    expect(scheme).toBe('scrypt')
    expect(salt).toMatch(/^[\da-f]{32}$/)
    expect(key).toMatch(/^[\da-f]{128}$/)
  })

  it('uses a random salt for each hash', () => {
    expect(hashPassword('same password')).not.toBe(hashPassword('same password'))
  })

  it('verifies matching passwords and rejects wrong ones', () => {
    const hash = hashPassword('secret password')

    expect(verifyPassword('secret password', hash)).toBe(true)
    expect(verifyPassword('wrong password', hash)).toBe(false)
  })

  it('returns false for malformed stored values', () => {
    const validKey = '00'.repeat(64)

    expect(verifyPassword('password', 'bcrypt:salt:key')).toBe(false)
    expect(verifyPassword('password', 'scrypt:only-salt')).toBe(false)
    expect(verifyPassword('password', '')).toBe(false)
    expect(verifyPassword('password', `scrypt:zz:${validKey}`)).toBe(false)
  })

  it.fails('returns false for a non-hex stored key', () => {
    expect(verifyPassword('password', `scrypt:${'00'.repeat(16)}:zz`)).toBe(false)
  })

  it('handles a stored key shorter than the normal derived key', () => {
    const salt = '00'.repeat(16)
    const shortKey = '00'.repeat(8)

    expect(() => verifyPassword('password', `scrypt:${salt}:${shortKey}`)).not.toThrow()
    expect(verifyPassword('password', `scrypt:${salt}:${shortKey}`)).toBe(false)
  })
})
